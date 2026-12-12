<?php

namespace App\Services\Advertising\Adapters;

use App\Exceptions\OAuthTokenExpiredException;
use App\Exceptions\ProviderRateLimitException;
use App\Models\ConnectedAdAccount;
use App\Models\ProviderDeveloperConfig;
use App\Services\Advertising\AccountMetadataEvidence;
use App\Services\Advertising\Contracts\AdvertisingProviderInterface;
use App\Services\Advertising\FetchBoundary;
use App\Services\Advertising\MetricOperand;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

class GoogleAdsAdapter implements AdvertisingProviderInterface
{
    protected ?ProviderDeveloperConfig $config;

    protected string $apiVersion = 'v26';

    public function __construct(?ProviderDeveloperConfig $config = null)
    {
        $this->config = $config ?? ProviderDeveloperConfig::where('provider', 'google')->first();
        if ($this->config && ! empty($this->config->api_version)) {
            $this->apiVersion = $this->config->api_version;
        }
    }

    public function getProviderName(): string
    {
        return 'google';
    }

    public function getAuthorizationUrl(string $state, string $redirectUri): string
    {
        $this->ensureConfigured();

        $params = http_build_query([
            'client_id' => $this->config->app_id,
            'redirect_uri' => $redirectUri,
            'state' => $state,
            'response_type' => 'code',
            'scope' => 'https://www.googleapis.com/auth/adwords',
            'access_type' => 'offline',
            'prompt' => 'consent',
        ]);

        return "https://accounts.google.com/o/oauth2/v2/auth?{$params}";
    }

    public function handleOAuthCallback(string $code, string $redirectUri): array
    {
        $this->ensureConfigured();

        $response = $this->executeHttp(function () use ($code, $redirectUri) {
            return Http::withoutRedirecting()->timeout(30)->connectTimeout(10)
                ->asForm()
                ->post('https://oauth2.googleapis.com/token', [
                    'client_id' => $this->config->app_id,
                    'client_secret' => $this->config->app_secret,
                    'redirect_uri' => $redirectUri,
                    'code' => $code,
                    'grant_type' => 'authorization_code',
                ]);
        }, 'oauth2.googleapis.com/token');

        if ($response->failed()) {
            // Strip this app's own secret before the provider's answer can reach a log.
            $body = (string) $response->body();
            $secret = (string) ($this->config->app_secret ?? '');
            if ($secret !== '') {
                $body = str_replace($secret, '••••••••', $body);
            }
            throw new RuntimeException('Google OAuth exchange failed: '.mb_substr($body, 0, 500));
        }

        $data = $response->json();

        return [
            'access_token' => $data['access_token'],
            'refresh_token' => $data['refresh_token'] ?? null,
            'expires_at' => now()->addSeconds($data['expires_in'] ?? 3600),
        ];
    }

    public function discoverAccounts(string $accessToken): array
    {
        $this->ensureConfigured();

        $headers = [
            'developer-token' => $this->config->developer_token,
        ];

        $response = $this->executeHttp(function () use ($accessToken, $headers) {
            return Http::withoutRedirecting()->timeout(30)->connectTimeout(10)
                ->withToken($accessToken)
                ->withHeaders($headers)
                ->get("https://googleads.googleapis.com/{$this->apiVersion}/customers:listAccessibleCustomers");
        }, 'customers:listAccessibleCustomers');

        if ($response->failed()) {
            throw new RuntimeException('Failed to discover Google Ads customers: '.$response->body());
        }

        $customerResourceNames = $response->json('resourceNames');
        if (! is_array($customerResourceNames) || ! array_is_list($customerResourceNames)) {
            throw new RuntimeException('Google discovery requires explicit resource names.');
        }$seenAccounts = [];
        $accounts = [];

        foreach ($customerResourceNames as $resourceName) {
            if (! is_string($resourceName) || ! preg_match('~^customers/[0-9]+$~D', $resourceName)) {
                throw new RuntimeException('Google customer resource malformed.');
            }FetchBoundary::unique($seenAccounts, $resourceName, 'Google discovery');
            $customerId = str_replace('customers/', '', $resourceName);
            $cleanId = str_replace('-', '', $customerId);

            $currency = null;
            $timezone = null;
            $accountName = "Google Ads Customer ({$customerId})";
            $status = 'ACCESSIBLE';

            // Discover native customer currency and timezone via search query (Phase 3)
            try {
                $detailResponse = $this->executeHttp(function () use ($accessToken, $headers, $cleanId) {
                    return Http::withoutRedirecting()->timeout(30)->connectTimeout(10)
                        ->withToken($accessToken)
                        ->withHeaders($headers)
                        ->post("https://googleads.googleapis.com/{$this->apiVersion}/customers/{$cleanId}/googleAds:search", [
                            'query' => 'SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.time_zone, customer.status FROM customer LIMIT 1',
                        ]);
                }, "customers/{$cleanId}/googleAds:search");

                if ($detailResponse->successful()) {
                    $results = $detailResponse->json('results', []);
                    if (! empty($results[0]['customer'])) {
                        $cust = $results[0]['customer'];
                        $currency = $cust['currencyCode'] ?? $currency;
                        $timezone = $cust['timeZone'] ?? $timezone;
                        $accountName = $cust['descriptiveName'] ?? $accountName;
                        $status = $cust['status'] ?? $status;
                    }
                }
            } catch (Throwable $e) {
                // Non-fatal if detail lookup for individual customer fails; fall back safely
                Log::debug("Could not fetch detailed metadata for Google Ads customer {$customerId}: ".$e->getMessage());
            }

            $accounts[] = [
                'provider' => 'google',
                'external_account_id' => $customerId,
                'account_name' => $accountName,
                'currency' => is_string($currency) && preg_match('/^[A-Z]{3}$/D', $currency) ? $currency : null,
                'timezone' => is_string($timezone) && in_array($timezone, \DateTimeZone::listIdentifiers(), true) ? $timezone : null,
                'metadata_source' => ['version' => AccountMetadataEvidence::VERSION, 'currency' => $currency, 'timezone' => $timezone],
                'raw_status' => $status,
            ];
        }

        return $accounts;
    }

    public function refreshToken(string $refreshToken): array
    {
        $this->ensureConfigured();

        $response = $this->executeHttp(function () use ($refreshToken) {
            return Http::withoutRedirecting()->timeout(30)->connectTimeout(10)
                ->asForm()
                ->post('https://oauth2.googleapis.com/token', [
                    'client_id' => $this->config->app_id,
                    'client_secret' => $this->config->app_secret,
                    'refresh_token' => $refreshToken,
                    'grant_type' => 'refresh_token',
                ]);
        }, 'oauth2.googleapis.com/token:refresh');

        if ($response->failed()) {
            throw new OAuthTokenExpiredException('Failed to refresh Google access token: '.$response->body(), 'google');
        }

        $data = $response->json();

        return [
            'access_token' => $data['access_token'],
            'refresh_token' => $refreshToken,
            'expires_at' => now()->addSeconds($data['expires_in'] ?? 3600),
        ];
    }

    public function fetchCampaigns(ConnectedAdAccount $account): array
    {
        $this->ensureConfigured();
        $customerId = str_replace('-', '', $account->external_account_id);
        $headers = [
            'developer-token' => $this->config->developer_token ?? '',
            'Authorization' => "Bearer {$account->access_token}",
        ];

        // 1. Fetch Ad Groups & Ads hierarchy with complete pagination
        $adHierarchy = [];
        $agPageToken = null;
        $agTokens = [];
        $agPages = 0;
        $seenAds = [];
        $hierarchyRaw = [];
        $groupParents = [];
        do {
            $payload = [
                'query' => 'SELECT campaign.id, ad_group.id, ad_group.name, ad_group.status, ad_group_ad.ad.id, ad_group_ad.ad.name, ad_group_ad.status FROM ad_group_ad',
            ];
            if ($agPageToken !== null) {
                $payload['pageToken'] = $agPageToken;
            }

            $adResponse = $this->executeWithTokenHandling($account, function () use ($headers, $customerId, $payload) {
                return Http::withoutRedirecting()->timeout(30)->connectTimeout(10)
                    ->withHeaders($headers)
                    ->post("https://googleads.googleapis.com/{$this->apiVersion}/customers/{$customerId}/googleAds:search", $payload);
            }, "customers/{$customerId}/googleAds:search:ad_group_ad");

            if (! $adResponse->successful()) {
                throw new RuntimeException('Google hierarchy fetch failed; no partial hierarchy.');
            }
            $adData = $adResponse->json();
            $hierarchyRaw[] = $adData;
            [$rows,$agPageToken] = FetchBoundary::google($adData, $agTokens, $agPages);

            foreach ($rows as $row) {
                $campId = FetchBoundary::id($row['campaign']['id'] ?? null, 'Google campaign');
                $agId = FetchBoundary::id($row['adGroup']['id'] ?? null, 'Google ad group');
                $adId = FetchBoundary::id($row['adGroupAd']['ad']['id'] ?? null, 'Google ad');
                FetchBoundary::unique($seenAds, $adId, 'Google hierarchy ad');
                if (isset($groupParents[$agId]) && $groupParents[$agId] !== $campId) {
                    throw new RuntimeException('Google ad group parent conflicts.');
                }
                $groupParents[$agId] = $campId;

                if ($campId && $agId) {
                    if (! isset($adHierarchy[$campId][$agId])) {
                        $adHierarchy[$campId][$agId] = [
                            'external_ad_set_id' => $agId,
                            'name' => $row['adGroup']['name'] ?? "Ad Group {$agId}",
                            'status' => strtoupper($row['adGroup']['status'] ?? 'ENABLED'),
                            'ads' => [],
                        ];
                    }

                    if ($adId) {
                        $adHierarchy[$campId][$agId]['ads'][] = [
                            'external_ad_id' => $adId,
                            'name' => $row['adGroupAd']['ad']['name'] ?? "Ad {$adId}",
                            'status' => strtoupper($row['adGroupAd']['status'] ?? 'ENABLED'),
                        ];
                    }
                }
            }

        } while ($agPageToken !== null);

        // 2. Fetch Campaigns with complete pagination
        $campaigns = [];
        $rawResponses = [];
        $nextPageToken = null;
        $tokens = [];
        $pages = 0;
        $seen = [];

        do {
            $payload = [
                'query' => 'SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type FROM campaign ORDER BY campaign.id',
            ];
            if ($nextPageToken !== null) {
                $payload['pageToken'] = $nextPageToken;
            }

            $response = $this->executeWithTokenHandling($account, function () use ($headers, $customerId, $payload) {
                return Http::withoutRedirecting()->timeout(30)->connectTimeout(10)
                    ->withHeaders($headers)
                    ->post("https://googleads.googleapis.com/{$this->apiVersion}/customers/{$customerId}/googleAds:search", $payload);
            }, "customers/{$customerId}/googleAds:search:campaign");

            if ($response->failed()) {
                throw new RuntimeException('Failed to fetch Google campaigns: '.$response->body());
            }

            $data = $response->json();
            $rawResponses[] = $data;

            [$results,$nextPageToken] = FetchBoundary::google($data, $tokens, $pages);

            foreach ($results as $row) {
                $c = $row['campaign'] ?? [];
                $campId = FetchBoundary::id($c['id'] ?? null, 'Google campaign');
                FetchBoundary::unique($seen, $campId, 'Google campaign');

                $adSets = [];
                if (isset($adHierarchy[$campId])) {
                    $adSets = array_values($adHierarchy[$campId]);
                }

                $campaigns[] = [
                    'external_campaign_id' => $campId,
                    'name' => $c['name'] ?? 'Unnamed Google Campaign',
                    'status' => strtoupper($c['status'] ?? 'ENABLED'),
                    'objective' => $c['advertisingChannelType'] ?? null,
                    'daily_budget' => null,
                    'lifetime_budget' => null,
                    'currency' => $account->currency,
                    'start_date' => null,
                    'end_date' => null,
                    'metadata' => $c,
                    'ad_sets' => $adSets,
                ];
            }

        } while ($nextPageToken !== null);

        foreach (array_keys($adHierarchy) as $cid) {
            if (! isset($seen[$cid])) {
                throw new RuntimeException('Google hierarchy parent absent from campaign roster.');
            }
        }

        return [
            'endpoint' => "/customers/{$customerId}/googleAds:search",
            'raw' => ['campaign_pages' => $rawResponses, 'ad_group_ad_pages' => $hierarchyRaw],
            'fetch_status' => 'complete_local_traversal_not_inventory_verified',
            'campaigns' => $campaigns,
        ];
    }

    public function fetchInsights(ConnectedAdAccount $account, string $startDate, string $endDate): array
    {
        $this->ensureConfigured();
        $customerId = str_replace('-', '', $account->external_account_id);
        $headers = [
            'developer-token' => $this->config->developer_token ?? '',
            'Authorization' => "Bearer {$account->access_token}",
        ];

        $metrics = [];
        $rawResponses = [];
        $recordedPages = [];
        $recordedBytes = 0;
        $nextPageToken = null;
        $tokens = [];
        $pages = 0;
        $seen = [];

        do {
            $payload = [
                'query' => "SELECT campaign.id, segments.date, metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions, metrics.conversions_value FROM campaign WHERE segments.date BETWEEN '{$startDate}' AND '{$endDate}'",
            ];
            if ($nextPageToken !== null) {
                $payload['pageToken'] = $nextPageToken;
            }

            $response = $this->executeWithTokenHandling($account, function () use ($headers, $customerId, $payload) {
                return Http::withoutRedirecting()->timeout(30)->connectTimeout(10)
                    ->withHeaders($headers)
                    ->post("https://googleads.googleapis.com/{$this->apiVersion}/customers/{$customerId}/googleAds:search", $payload);
            }, "customers/{$customerId}/googleAds:search:insights");

            if ($response->failed()) {
                throw new RuntimeException('Failed to fetch Google insights: '.$response->body());
            }

            // Capture original reporting bytes before Laravel JSON decoding or MetricOperand float conversion.
            // Capture is evidence only, not a qualified exact metric/import contract.
            $body = $response->body();
            $recordedBytes+=strlen($body);
            if($recordedBytes>16*1024*1024||strlen($body)>8*1024*1024){throw new RuntimeException('Google original reporting page exceeds evidence capture limit; no partial import.');}
            $recordedPages[] = ['body' => $body, 'sha256' => hash('sha256',$body),
                'request' => ['endpoint' => "/customers/{$customerId}/googleAds:search", 'api_version' => $this->apiVersion,
                    'query' => $payload['query'], 'page_token' => $payload['pageToken'] ?? null],
                'account_external_id' => $account->external_account_id, 'currency' => $account->currency, 'timezone' => $account->timezone,
                'start_date' => $startDate, 'end_date' => $endDate, 'retrieved_at' => now()->toIso8601String(),
                'request_id' => $response->header('request-id'), 'status' => $response->status(),
                'precision_state' => 'original_body_retained_not_yet_qualified'];
            $data = $response->json();
            $rawResponses[] = $data;

            [$results,$nextPageToken] = FetchBoundary::google($data, $tokens, $pages);

            foreach ($results as $row) {
                $c = $row['campaign'] ?? [];
                $m = $row['metrics'] ?? [];
                $s = $row['segments'] ?? [];
                $id = FetchBoundary::id($c['id'] ?? null, 'Google metric campaign');
                $date = $s['date'] ?? null;
                if (! is_string($date)) {
                    throw new RuntimeException('Google metric date missing.');
                }FetchBoundary::unique($seen, $id.'|'.$date, 'Google metric');

                $spend = MetricOperand::read($m, 'costMicros', false, 1000000);

                $metrics[] = [
                    'external_campaign_id' => $id,
                    'external_ad_set_id' => null,
                    'external_ad_id' => null,
                    'date' => $s['date'] ?? null,
                    'spend' => $spend,
                    'impressions' => MetricOperand::read($m, 'impressions', true),
                    'clicks' => MetricOperand::read($m, 'clicks', true),
                    'conversions' => MetricOperand::read($m, 'conversions'),
                    'conversion_value' => MetricOperand::read($m, 'conversionsValue'),
                ];
            }

        } while ($nextPageToken !== null);

        return [
            'endpoint' => "/customers/{$customerId}/googleAds:search/insights",
            'raw' => $rawResponses,
            'recorded_response_pages' => $recordedPages,
            'fetch_status' => 'complete_local_traversal_not_inventory_verified',
            'metrics' => $metrics,
        ];
    }

    /**
     * Execute an HTTP call with automatic token refresh if token expired.
     */
    protected function executeWithTokenHandling(ConnectedAdAccount $account, callable $callback, string $endpoint): Response
    {
        $response = $this->executeHttp($callback, $endpoint);

        if ($response->status() === 401 && ! empty($account->refresh_token)) {
            Log::info("Google access token expired for account #{$account->id}. Attempting automatic refresh...");
            try {
                $refreshed = $this->refreshToken($account->refresh_token);
                $account->update([
                    'access_token' => $refreshed['access_token'],
                    'expires_at' => $refreshed['expires_at'],
                ]);
                // Retry once with new token
                $response = $this->executeHttp($callback, $endpoint);
            } catch (Throwable $refreshEx) {
                $account->update(['status' => 'token_expired']);
                throw new OAuthTokenExpiredException('Google OAuth token expired and auto-refresh failed: '.$refreshEx->getMessage(), 'google', $account->id);
            }
        } elseif ($response->status() === 401 || $response->status() === 403) {
            $account->update(['status' => 'token_expired']);
            throw new OAuthTokenExpiredException("Google authorization rejected: HTTP {$response->status()}", 'google', $account->id);
        }

        return $response;
    }

    /**
     * Execute HTTP request with exponential backoff for transient 429/5xx errors.
     */
    protected function executeHttp(callable $call, string $endpoint): Response
    {
        $start = microtime(true);
        $attempts = 0;
        $maxAttempts = 3;
        $delayMs = 200;

        while (true) {
            $attempts++;
            try {
                /** @var Response $response */
                $response = $call();

                if ($response->status() === 429) {
                    if ($attempts >= $maxAttempts) {
                        Log::warning("Google Ads rate limit hit (429) after {$attempts} attempts", [
                            'endpoint' => $endpoint,
                            'duration_ms' => round((microtime(true) - $start) * 1000, 2),
                        ]);
                        throw new ProviderRateLimitException('Google Ads rate limit reached.', 'google');
                    }
                    usleep($delayMs * 1000);
                    $delayMs *= 2;

                    continue;
                }

                if ($response->serverError() && $attempts < $maxAttempts) {
                    usleep($delayMs * 1000);
                    $delayMs *= 2;

                    continue;
                }

                return $response;
            } catch (ConnectionException $e) {
                if ($attempts >= $maxAttempts) {
                    Log::error('Google Ads network connection error', [
                        'endpoint' => $endpoint,
                        'error' => $e->getMessage(),
                    ]);
                    throw $e;
                }
                usleep($delayMs * 1000);
                $delayMs *= 2;
            }
        }
    }

    protected function ensureConfigured(): void
    {
        if (! $this->config || empty($this->config->app_id) || empty($this->config->app_secret)) {
            throw new RuntimeException('Google Ads API credentials have not been configured.');
        }
    }
}
