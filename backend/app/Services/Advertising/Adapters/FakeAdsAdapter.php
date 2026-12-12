<?php

namespace App\Services\Advertising\Adapters;

use App\Models\ConnectedAdAccount;
use App\Services\Advertising\Contracts\AdvertisingProviderInterface;

/**
 * A provider that answers without the network, used only when advertising.fake_provider is on.
 * It exists so the OAuth handoff (state, code exchange, discovery, redirect) can be tested end to end
 * without a real platform account. It never ships enabled.
 */
class FakeAdsAdapter implements AdvertisingProviderInterface
{
    public function __construct(private readonly string $provider = 'meta') {}

    public function getAuthorizationUrl(string $state, string $redirectUri): string
    {
        return "https://fake-{$this->provider}.test/oauth?state={$state}&redirect_uri=".urlencode($redirectUri);
    }

    public function handleOAuthCallback(string $code, string $redirectUri): array
    {
        if ($code !== 'good-code') {
            throw new \RuntimeException('Fake provider refused the code.');
        }

        return ['access_token' => 'fake-access-token', 'refresh_token' => null, 'expires_in' => 3600];
    }

    public function discoverAccounts(string $accessToken): array
    {
        return [
            [
                'external_account_id' => 'fake-'.$this->provider.'-1',
                'account_name' => 'Fake Ad Account',
                'currency' => 'EGP',
                'timezone' => 'Africa/Cairo',
                'status' => 'active',
            ],
        ];
    }

    public function refreshToken(string $refreshToken): array
    {
        return ['access_token' => 'fake-access-token', 'expires_in' => 3600];
    }

    public function getProviderName(): string
    {
        return $this->provider;
    }

    public function fetchCampaigns(ConnectedAdAccount $account): array
    {
        return [];
    }

    public function fetchInsights(ConnectedAdAccount $account, string $startDate, string $endDate): array
    {
        return [];
    }
}
