<?php

namespace App\Services\Advertising\Adapters;

use App\Exceptions\OAuthTokenExpiredException;
use App\Exceptions\ProviderRateLimitException;
use App\Models\ConnectedAdAccount;
use App\Models\ProviderDeveloperConfig;
use App\Services\Advertising\Contracts\AdvertisingProviderInterface;
use App\Services\Advertising\Contracts\PkceOAuthProviderInterface;
use App\Services\Advertising\Reports\XDeliveryParser;
use Carbon\CarbonImmutable;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * X Ads API connector on OAuth 2.0 (authorization code + PKCE). Delivery-only until
 * conversion semantics are independently implemented.
 *
 * Why OAuth 2.0 and not OAuth 1.0a: X disables OAuth 1.0a for apps created from
 * December 1, 2026 and retires it on 2027-03-31 (docs.x.com, "Making Authenticated
 * Requests"). The Ads API accepts an OAuth 2.0 user token as `Authorization: Bearer`.
 *
 * Scopes:
 * - `ads.read`: this platform only reads delivery data, it never writes to a campaign.
 * - `offline.access`: without it X issues no refresh token and the access token dies
 *   after two hours, which would disconnect every account twice a day.
 *
 * Security:
 * - PKCE S256: a fresh verifier per attempt, stored encrypted under the OAuth state for
 *   10 minutes and deleted the moment it is used (single use, even when X refuses).
 * - The client secret stays on the server: the code exchange and every refresh use HTTP
 *   Basic auth at the token endpoint, never a URL parameter.
 * - X refresh tokens are single-use; a refresh writes the rotated pair back to the
 *   account, otherwise the next refresh is rejected.
 * - Tokens live on ConnectedAdAccount behind the model's `encrypted` cast.
 */
class XAdsAdapter implements AdvertisingProviderInterface, PkceOAuthProviderInterface
{
    public const AUTHORIZE_URL = 'https://x.com/i/oauth2/authorize';

    public const TOKEN_URL = 'https://api.x.com/2/oauth2/token';

    public const API_BASE = 'https://ads-api.x.com';

    /** Read-only delivery access plus a refresh token. No write scope is requested. */
    public const SCOPES = 'ads.read offline.access';

    /** How long a started authorization may take before its verifier is dropped. */
    private const PKCE_TTL_SECONDS = 600;

    private const PKCE_CACHE_PREFIX = 'x-oauth2-pkce:';

    public function __construct(private ?ProviderDeveloperConfig $config = null)
    {
        $this->config ??= ProviderDeveloperConfig::where('provider', 'x')->first();
    }

    public function getProviderName(): string
    {
        return 'x';
    }

    /** X's OAuth 2.0 client ID and client secret, saved by an administrator. */
    private function ensureConfigured(): void
    {
        if (! $this->config?->is_enabled || ! $this->config?->app_id || ! $this->config?->app_secret) {
            throw new RuntimeException('X OAuth 2.0 client ID and client secret required.');
        }
    }

    public function getAuthorizationUrl(string $state, string $redirectUri): string
    {
        $this->ensureConfigured();

        // The verifier never leaves the server; X only receives its SHA-256 challenge.
        $verifier = Str::random(64);
        Cache::put(self::PKCE_CACHE_PREFIX.$state, Crypt::encryptString($verifier), self::PKCE_TTL_SECONDS);

        return self::AUTHORIZE_URL.'?'.http_build_query([
            'response_type' => 'code',
            'client_id' => $this->config->app_id,
            'redirect_uri' => $redirectUri,
            'scope' => self::SCOPES,
            'state' => $state,
            'code_challenge' => self::challenge($verifier),
            'code_challenge_method' => 'S256',
        ], '', '&', PHP_QUERY_RFC3986);
    }

    /** RFC 7636 S256: base64url(sha256(verifier)) without padding. */
    private static function challenge(string $verifier): string
    {
        return rtrim(strtr(base64_encode(hash('sha256', $verifier, true)), '+/', '-_'), '=');
    }

    public function handlePkceCallback(string $code, string $redirectUri, string $state): array
    {
        $this->ensureConfigured();

        $key = self::PKCE_CACHE_PREFIX.$state;
        $sealed = Cache::get($key);
        if (! is_string($sealed)) {
            throw new RuntimeException('X authorization expired or was already used. Start the connection again.');
        }
        // Consumed before the network call: a code can never be replayed with this verifier.
        Cache::forget($key);
        $verifier = Crypt::decryptString($sealed);

        $res = $this->postToken([
            'grant_type' => 'authorization_code',
            'code' => $code,
            'redirect_uri' => $redirectUri,
            'code_verifier' => $verifier,
        ]);

        if ($res->failed() || empty($res->json('access_token'))) {
            // The body can echo the code or the verifier, so it is never logged.
            throw new RuntimeException('X authorization code exchange failed (HTTP '.$res->status().'). Start the connection again.');
        }

        return $this->tokenPayload($res, null);
    }

    /**
     * The plain OAuth 2.0 callback has no state, so it cannot find the PKCE verifier.
     * IntegrationController routes X through handlePkceCallback() instead.
     */
    public function handleOAuthCallback(string $code, string $redirectUri): array
    {
        throw new RuntimeException('X exchanges its authorization code with the OAuth state; use handlePkceCallback().');
    }

    public function refreshToken(string $refreshToken): array
    {
        $this->ensureConfigured();

        $res = $this->postToken([
            'grant_type' => 'refresh_token',
            'refresh_token' => $refreshToken,
        ]);

        if ($res->failed() || empty($res->json('access_token'))) {
            throw new OAuthTokenExpiredException('Failed to refresh the X access token (HTTP '.$res->status().'). Reconnect X.', 'x');
        }

        return $this->tokenPayload($res, $refreshToken);
    }

    private function postToken(array $form): Response
    {
        return Http::withBasicAuth($this->config->app_id, $this->config->app_secret)
            ->asForm()
            ->timeout(30)
            ->connectTimeout(10)
            ->post(self::TOKEN_URL, $form);
    }

    private function tokenPayload(Response $res, ?string $fallbackRefresh): array
    {
        // The documented lifetime is two hours; the returned value always wins.
        $ttl = (int) ($res->json('expires_in') ?? 7200);

        return [
            'access_token' => (string) $res->json('access_token'),
            'refresh_token' => $res->json('refresh_token') ?? $fallbackRefresh,
            'expires_at' => now()->addSeconds(max(0, $ttl)),
            'scope' => $res->json('scope'),
        ];
    }

    /** One GET against the Ads API with the bearer token, translated to our exceptions. */
    private function request(string $accessToken, string $path, array $query = []): array
    {
        $url = self::API_BASE.'/'.$this->apiVersion().$path;
        try {
            $res = Http::withToken($accessToken)->timeout(30)->connectTimeout(10)->get($url, $query);
        } catch (\Throwable) {
            throw new RuntimeException('X request failed before a response; credentials and request details are not logged.');
        }
        if ($res->status() === 401) {
            throw new OAuthTokenExpiredException('X rejected the access token; refresh it or reconnect.', 'x');
        }
        if ($res->status() === 429) {
            throw new ProviderRateLimitException('X rate limited. Respect provider reset before retrying.', 'x');
        }
        if (! $res->successful()) {
            throw new RuntimeException('X request failed (HTTP '.$res->status().').');
        }
        $json = $res->json();
        if (! is_array($json)) {
            throw new RuntimeException('X response is not a JSON object.');
        }

        return $json;
    }

    private function apiVersion(): string
    {
        $version = $this->config?->api_version ?: '12';
        if (! preg_match('/^\d{1,3}$/', $version)) {
            throw new RuntimeException('X API version must be numeric.');
        }

        return $version;
    }

    private function pages(string $accessToken, string $path): array
    {
        $out = [];
        $cursor = null;
        $seen = [];
        do {
            $j = $this->request($accessToken, $path, array_filter(['count' => 1000, 'cursor' => $cursor], fn ($x) => $x !== null));
            if (! isset($j['data']) || ! is_array($j['data'])) {
                throw new RuntimeException('X collection data missing.');
            }
            array_push($out, ...$j['data']);
            $cursor = $j['next_cursor'] ?? null;
            if ($cursor === '0' || $cursor === 0 || $cursor === '') {
                $cursor = null;
            }
            if ($cursor !== null && isset($seen[$cursor])) {
                throw new RuntimeException('X repeated collection cursor.');
            }
            if ($cursor !== null) {
                $seen[$cursor] = true;
            }
            if (count($seen) > 1000) {
                throw new RuntimeException('X pagination local cap.');
            }
        } while ($cursor !== null);

        return $out;
    }

    public function discoverAccounts(string $accessToken): array
    {
        $out = [];
        foreach ($this->pages($accessToken, '/accounts') as $a) {
            if (empty($a['id'])) {
                throw new RuntimeException('X account ID missing.');
            }
            $curr = [];
            foreach ($this->pages($accessToken, '/accounts/'.rawurlencode($a['id']).'/funding_instruments') as $f) {
                if (! empty($f['currency'])) {
                    $curr[] = $f['currency'];
                } else {
                    throw new RuntimeException('X funding instrument currency missing.');
                }
            }
            $curr = array_values(array_unique($curr));
            $out[] = [
                'provider' => 'x',
                'external_account_id' => (string) $a['id'],
                'account_name' => $a['name'] ?? $a['id'],
                'timezone' => $a['timezone'] ?? null,
                'currency' => count($curr) === 1 ? $curr[0] : null,
                'reporting_mode' => 'campaign_delivery_only',
                'funding_currency_count' => count($curr),
            ];
        }

        return $out;
    }

    public function fetchCampaigns(ConnectedAdAccount $a): array
    {
        return ['endpoint' => 'not_requested_delivery_only', 'raw' => [], 'campaigns' => []];
    }

    public function fetchInsights(ConnectedAdAccount $a, string $s, string $e): array
    {
        throw new RuntimeException('X BILLING/ENGAGEMENT delivery is separate. Conversion/revenue import unavailable, not zero.');
    }

    public function deliveryReport(ConnectedAdAccount $a, string $start, string $end): array
    {
        $this->assertUsableToken($a);
        if (! $a->timezone || ! in_array($a->timezone, \DateTimeZone::listIdentifiers(), true) || ! $a->currency) {
            throw new RuntimeException('X verified account timezone and funding currency required.');
        }
        $s = CarbonImmutable::createFromFormat('!Y-m-d', $start, $a->timezone);
        $e = CarbonImmutable::createFromFormat('!Y-m-d', $end, $a->timezone);
        if (! $s || ! $e || $s->toDateString() !== $start || $e->toDateString() !== $end || $s->gt($e) || $s->diffInDays($e) > 6 || $e->gte(CarbonImmutable::now($a->timezone)->startOfDay())) {
            throw new RuntimeException('X synchronous delivery supports 1-7 completed local calendar days.');
        }

        try {
            return $this->buildDelivery($a, $s, $e, $start, $end);
        } catch (OAuthTokenExpiredException $e401) {
            // One silent refresh per call: X access tokens last two hours, so a report
            // pulled later in the day is the normal case, not an error for the user.
            if (! $this->refreshAccountToken($a)) {
                throw $e401;
            }

            return $this->buildDelivery($a, $s, $e, $start, $end);
        }
    }

    private function buildDelivery(ConnectedAdAccount $a, CarbonImmutable $s, CarbonImmutable $e, string $start, string $end): array
    {
        // Re-read currencies to reject a funding change after discovery.
        $funding = $this->pages($a->access_token, '/accounts/'.rawurlencode($a->external_account_id).'/funding_instruments');
        $fundingIds = [];
        foreach ($funding as $f) {
            if (($f['currency'] ?? null) !== $a->currency || empty($f['id'])) {
                throw new RuntimeException('X mixed/changed/missing funding currency. Reconnect or split accounts.');
            }
            $fundingIds[] = $f['id'];
        }
        $campaigns = $this->pages($a->access_token, '/accounts/'.rawurlencode($a->external_account_id).'/campaigns');
        foreach ($campaigns as $c) {
            if (empty($c['id']) || ! in_array($c['funding_instrument_id'] ?? null, $fundingIds, true)) {
                throw new RuntimeException('X campaign funding linkage missing or unknown.');
            }
        }
        if (count($campaigns) > 1000) {
            throw new RuntimeException('X local campaign cap reached; use future async backfill.');
        }
        $rows = [];
        foreach (array_chunk(array_column($campaigns, 'id'), 20) as $ids) {
            $j = $this->request($a->access_token, '/stats/accounts/'.rawurlencode($a->external_account_id), ['entity' => 'CAMPAIGN', 'entity_ids' => implode(',', $ids), 'start_time' => $s->toIso8601String(), 'end_time' => $e->addDay()->toIso8601String(), 'granularity' => 'DAY', 'placement' => 'ALL_ON_TWITTER', 'metric_groups' => 'ENGAGEMENT,BILLING']);
            array_push($rows, ...(new XDeliveryParser)->parse($j, $ids, $start, $end, $a->timezone, $a->currency));
        }

        return [
            'provider' => 'x',
            'status' => 'delivery_only',
            'rows' => $rows,
            'placement' => 'ALL_ON_TWITTER',
            'revenue_optimizer_eligible' => false,
            'limits' => [
                'Source-derived DAY fixtures only, no live daily report tested.',
                'Clicks are aggregate engagement clicks, not guaranteed link clicks.',
                'Off-platform placements and conversion JSON metrics are not implemented.',
                'Billed spend is preliminary and can restate up to 14 days.',
            ],
        ];
    }

    /**
     * An account connected with the retired OAuth 1.0a flow holds a JSON token/secret
     * pair; it cannot work with bearer auth and must be reconnected once.
     */
    private function assertUsableToken(ConnectedAdAccount $a): void
    {
        if (! is_string($a->access_token) || $a->access_token === '') {
            throw new OAuthTokenExpiredException('This X account has no access token. Reconnect it.', 'x');
        }
        if (str_starts_with(ltrim($a->access_token), '{')) {
            throw new OAuthTokenExpiredException('This X account was connected with the retired OAuth 1.0a flow. Reconnect it once to move it to OAuth 2.0.', 'x');
        }
    }

    /** Store the rotated pair; X invalidates the old refresh token after every use. */
    private function refreshAccountToken(ConnectedAdAccount $a): bool
    {
        if (empty($a->refresh_token)) {
            return false;
        }
        $fresh = $this->refreshToken($a->refresh_token);
        $a->update([
            'access_token' => $fresh['access_token'],
            'refresh_token' => $fresh['refresh_token'],
            'token_expires_at' => $fresh['expires_at'],
        ]);

        return true;
    }
}
