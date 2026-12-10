<?php

namespace App\Services\Social\Connectors;

use App\Exceptions\SocialNotConfiguredException;
use App\Exceptions\SocialPublishException;
use App\Models\SocialAccount;
use App\Services\Social\Contracts\SocialConnector;
use App\Services\Social\SocialTokenRefresher;
use Illuminate\Support\Facades\Http;

/**
 * Shared behaviour for the real provider adapters: capability lookup, the configured check, and
 * the guard that keeps an unverified adapter from sending anything to a live API.
 */
abstract class BaseConnector implements SocialConnector
{
    public function capabilities(): array
    {
        return (array) config('social.providers.'.$this->provider().'.capabilities', []);
    }

    public function isConfigured(SocialAccount $account): bool
    {
        if ($account->provider !== $this->provider() || $account->status !== SocialAccount::STATUS_CONNECTED) {
            return false;
        }

        foreach ($this->requiredCredentials() as $key) {
            if (blank($account->{$key})) {
                return false;
            }
        }

        return true;
    }

    public function metrics(SocialAccount $account, string $providerPostId): array
    {
        throw new SocialNotConfiguredException(
            "Organic metrics are not implemented for {$this->provider()} yet, so nothing is reported as if it were."
        );
    }

    /** @return string[] */
    protected function requiredCredentials(): array
    {
        return (array) config('social.providers.'.$this->provider().'.required_credentials', ['access_token']);
    }

    protected function requireConfigured(SocialAccount $account): void
    {
        if ($account->provider !== $this->provider()) {
            throw SocialNotConfiguredException::missingAccount($this->provider());
        }

        // An expired token is not a missing credential: the account has to be connected again, and
        // saying so is more use to a person than listing access_token as absent.
        if ($account->status === SocialAccount::STATUS_EXPIRED) {
            throw SocialNotConfiguredException::expired($this->provider());
        }

        if ($this->isConfigured($account)) {
            return;
        }

        $missing = array_values(array_filter($this->requiredCredentials(), fn ($key) => blank($account->{$key})));
        throw SocialNotConfiguredException::missingCredentials($this->provider(), $missing ?: ['access_token']);
    }

    /**
     * Renew a short-lived token before it is used, then apply the usual guards. A refresh that
     * cannot happen leaves the account marked expired, and the guard below says so.
     */
    protected function requireReady(SocialAccount $account): void
    {
        app(SocialTokenRefresher::class)->ensureFresh($account);
        $this->requireConfigured($account);
        $this->requireVerified();
    }

    /**
     * A connector that has never been exercised against the provider's live API must not publish.
     * The switch is deployment-wide and off by default, so enabling it is a deliberate act.
     */
    protected function requireVerified(): void
    {
        if (! config('social.allow_unverified_connectors')) {
            throw SocialNotConfiguredException::unverified($this->provider());
        }
    }

    /**
     * Send the request and turn a provider refusal into a SocialPublishException whose message
     * never echoes the upstream body, because those bodies can carry request details.
     */
    protected function send(string $url, array $payload, SocialAccount $account): array
    {
        $response = Http::withToken((string) $account->access_token)
            ->acceptJson()
            ->timeout(20)
            ->post($url, $payload);

        if ($response->failed()) {
            throw new SocialPublishException(
                'provider_rejected',
                "{$this->provider()} rejected the post (HTTP {$response->status()})."
            );
        }

        return (array) $response->json();
    }
}
