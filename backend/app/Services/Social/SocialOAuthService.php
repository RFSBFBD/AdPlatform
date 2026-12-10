<?php

namespace App\Services\Social;

use App\Exceptions\SocialOAuthException;
use App\Models\AuditLog;
use App\Models\SocialAccount;
use App\Services\Advertising\OAuthManager;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/**
 * The connect flow for organic social accounts: the provider sign-in page, the code exchange, and
 * the refresh that keeps a short-lived token usable.
 *
 * The person never handles a provider token. The client asks for a sign-in address, the provider
 * sends the code back to the registered page, and the tokens land encrypted on the account row.
 *
 * The state is the advertising connector's state store with a "social:" prefix, so a state minted
 * for an ads connection can never complete an organic one, and the PKCE verifier never leaves the
 * server: only its S256 challenge goes to the provider.
 */
class SocialOAuthService
{
    public const STATE_PREFIX = 'social:';

    /** The verifier lives for the same 15 minutes as its state. */
    private const PKCE_TTL_SECONDS = 900;

    public function __construct(
        private OAuthManager $states,
        private SocialConnectorManager $connectors,
    ) {
    }

    /** Providers whose client id is present, so a sign-in can actually start. */
    public function readyProviders(): array
    {
        $out = [];
        foreach ((array) config('social.oauth', []) as $provider => $cfg) {
            if (filled($cfg['client_id'] ?? null)) {
                $out[] = (string) $provider;
            }
        }

        return $out;
    }

    public function isReady(string $provider): bool
    {
        return in_array(strtolower($provider), $this->readyProviders(), true);
    }

    /**
     * @return array{provider:string,auth_url:string,state:string,redirect_uri:string}
     */
    public function authorizationUrl(string $provider, int $userId, string $redirectUri): array
    {
        $provider = $this->normalise($provider);
        $cfg = $this->config($provider);

        // The client does not choose where a token-bearing code comes back to.
        if (! $this->states->isAllowedRedirectUri($redirectUri)) {
            throw SocialOAuthException::redirectNotAllowed($redirectUri);
        }

        $state = $this->states->generateState(self::STATE_PREFIX.$provider, $userId);

        $params = [
            'response_type' => 'code',
            'client_id' => $cfg['client_id'],
            'redirect_uri' => $redirectUri,
            'scope' => implode(' ', (array) ($cfg['scopes'] ?? [])),
            'state' => $state,
        ];

        if (! empty($cfg['pkce'])) {
            $verifier = $this->newVerifier();
            Cache::put($this->pkceKey($state), $verifier, self::PKCE_TTL_SECONDS);
            $params['code_challenge'] = self::challenge($verifier);
            $params['code_challenge_method'] = 'S256';
        }

        return [
            'provider' => $provider,
            'auth_url' => $cfg['authorize_url'].'?'.http_build_query($params, '', '&', PHP_QUERY_RFC3986),
            'state' => $state,
            'redirect_uri' => $redirectUri,
        ];
    }

    public function complete(string $provider, int $userId, string $code, string $state, string $redirectUri): SocialAccount
    {
        $provider = $this->normalise($provider);
        $cfg = $this->config($provider);

        if (! $this->states->isAllowedRedirectUri($redirectUri)) {
            throw SocialOAuthException::redirectNotAllowed($redirectUri);
        }

        // Single use: the store forgets the state whether or not the rest of this call succeeds.
        if ($this->states->validateState($state, self::STATE_PREFIX.$provider, $userId) === null) {
            throw SocialOAuthException::invalidState();
        }

        $verifier = null;
        if (! empty($cfg['pkce'])) {
            $verifier = Cache::pull($this->pkceKey($state));
            if (! is_string($verifier) || $verifier === '') {
                throw SocialOAuthException::invalidState('The sign-in return had no matching PKCE verifier, so the code was not exchanged.');
            }
        }

        $token = $this->requestToken($provider, $cfg, array_filter([
            'grant_type' => 'authorization_code',
            'code' => $code,
            'redirect_uri' => $redirectUri,
            'code_verifier' => $verifier,
        ], fn ($value) => $value !== null));

        $profile = $this->fetchProfile($provider, $cfg, $token['access_token']);

        return $this->store($provider, $userId, $profile, $token);
    }

    /** Exchange the refresh token for a new access token. The old refresh token survives when the provider sends none. */
    public function refresh(SocialAccount $account): SocialAccount
    {
        $provider = $this->normalise($account->provider);
        $cfg = $this->config($provider);

        if (blank($account->refresh_token)) {
            throw SocialOAuthException::refreshUnavailable($provider);
        }

        $token = $this->requestToken($provider, $cfg, [
            'grant_type' => 'refresh_token',
            'refresh_token' => (string) $account->refresh_token,
        ]);

        $account->forceFill([
            'access_token' => $token['access_token'],
            'refresh_token' => $token['refresh_token'] ?? $account->refresh_token,
            'token_expires_at' => $token['expires_at'],
            'status' => SocialAccount::STATUS_CONNECTED,
        ])->save();

        return $account->refresh();
    }

    private function store(string $provider, int $userId, array $profile, array $token): SocialAccount
    {
        $account = SocialAccount::firstOrNew([
            'user_id' => $userId,
            'provider' => $provider,
            'provider_account_id' => $profile['provider_account_id'],
        ]);

        $account->fill([
            'account_type' => $profile['account_type'],
            'name' => $profile['name'],
            'handle' => $profile['handle'],
            'access_token' => $token['access_token'],
            'refresh_token' => $token['refresh_token'] ?? $account->refresh_token,
            'token_expires_at' => $token['expires_at'],
            'capabilities' => $this->connectors->connector($provider)->capabilities(),
            'status' => SocialAccount::STATUS_CONNECTED,
        ]);

        if (blank($account->ai_comment_mode)) {
            $account->ai_comment_mode = SocialAccount::AI_COMMENTS_OFF;
        }

        $account->save();

        AuditLog::log('social.account_connected', $userId, 'social_account', (string) $account->id, [
            'provider' => $provider,
            'via' => 'oauth',
        ]);

        return $account;
    }

    /**
     * @param  array<string,mixed>  $params
     * @return array{access_token:string,refresh_token:?string,expires_at:?\Illuminate\Support\Carbon,scopes:?array}
     */
    private function requestToken(string $provider, array $cfg, array $params): array
    {
        $request = Http::asForm()->acceptJson()->timeout(20);

        if (($cfg['client_auth'] ?? 'basic') === 'basic' && filled($cfg['client_secret'] ?? null)) {
            $request = $request->withBasicAuth((string) $cfg['client_id'], (string) $cfg['client_secret']);
        } else {
            $params['client_id'] = $cfg['client_id'];
            if (filled($cfg['client_secret'] ?? null)) {
                $params['client_secret'] = $cfg['client_secret'];
            }
        }

        $response = $request->post($cfg['token_url'], $params);

        if ($response->failed()) {
            // The provider's body can echo the code and the client id, so only the status travels on.
            throw SocialOAuthException::providerRejected($provider, $response->status());
        }

        $body = (array) $response->json();
        $accessToken = $body['access_token'] ?? null;

        if (blank($accessToken)) {
            throw SocialOAuthException::providerRejected($provider, $response->status(), 'the response carried no access token');
        }

        return [
            'access_token' => (string) $accessToken,
            'refresh_token' => filled($body['refresh_token'] ?? null) ? (string) $body['refresh_token'] : null,
            'expires_at' => isset($body['expires_in']) ? now()->addSeconds((int) $body['expires_in']) : null,
            'scopes' => filled($body['scope'] ?? null)
                ? (array) preg_split('/\s+/', (string) $body['scope'], -1, PREG_SPLIT_NO_EMPTY)
                : null,
        ];
    }

    /** @return array{provider_account_id:string,name:string,handle:?string,account_type:?string} */
    private function fetchProfile(string $provider, array $cfg, string $accessToken): array
    {
        $map = (array) ($cfg['profile'] ?? []);
        $url = (string) ($map['url'] ?? '');
        if ($url === '') {
            throw SocialOAuthException::notConfigured($provider);
        }

        $response = Http::withToken($accessToken)->acceptJson()->timeout(20)->get($url);

        if ($response->failed()) {
            throw SocialOAuthException::providerRejected($provider, $response->status(), 'the account profile could not be read');
        }

        $body = (array) $response->json();
        $pick = static function (string $path) use ($body): ?string {
            $value = $body;
            foreach (explode('.', $path) as $key) {
                if (! is_array($value) || ! array_key_exists($key, $value)) {
                    return null;
                }
                $value = $value[$key];
            }

            return is_scalar($value) ? (string) $value : null;
        };

        $id = $pick((string) ($map['id'] ?? 'data.id'));
        if (blank($id)) {
            throw SocialOAuthException::providerRejected($provider, $response->status(), 'the account profile had no id');
        }

        return [
            'provider_account_id' => $id,
            'name' => $pick((string) ($map['name'] ?? 'data.name')) ?: $id,
            'handle' => $pick((string) ($map['handle'] ?? 'data.username')),
            'account_type' => null,
        ];
    }

    private function normalise(string $provider): string
    {
        $provider = strtolower(trim($provider));

        if (! is_array(config('social.oauth.'.$provider))) {
            throw SocialOAuthException::unknownProvider($provider);
        }

        return $provider;
    }

    /** @return array<string,mixed> */
    private function config(string $provider): array
    {
        $cfg = (array) config('social.oauth.'.$provider);

        if (blank($cfg['client_id'] ?? null)) {
            throw SocialOAuthException::notConfigured($provider);
        }

        return $cfg;
    }

    private function newVerifier(): string
    {
        // 43-128 characters from the unreserved set; 64 alphanumerics sits safely inside it.
        return Str::random(64);
    }

    public static function challenge(string $verifier): string
    {
        return rtrim(strtr(base64_encode(hash('sha256', $verifier, true)), '+/', '-_'), '=');
    }

    private function pkceKey(string $state): string
    {
        return 'social_oauth_pkce:'.$state;
    }
}
