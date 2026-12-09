<?php

namespace Tests\Feature;

use App\Exceptions\OAuthTokenExpiredException;
use App\Models\ConnectedAdAccount;
use App\Models\ProviderDeveloperConfig;
use App\Models\User;
use App\Services\Advertising\Adapters\XAdsAdapter;
use App\Services\Advertising\Reports\XDeliveryParser;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use RuntimeException;
use Tests\TestCase;

/**
 * X Ads on OAuth 2.0 (authorization code + PKCE). Every network call is faked; no test
 * touches X. The five behaviours that matter are: the authorize URL carries a PKCE
 * challenge and no secret, the code exchange proves the verifier and is single use,
 * refresh rotates the single-use refresh token, a rejected redirect is refused before
 * any network call, and a 401 mid-report is refreshed once and retried.
 */
class XAdapterTest extends TestCase
{
    use RefreshDatabase;

    private const REDIRECT = 'https://app.test/accounts';

    private function adapter(): XAdsAdapter
    {
        return new XAdsAdapter(new ProviderDeveloperConfig([
            'app_id' => 'fixture-client-id',
            'app_secret' => 'fixture-client-secret',
            'is_enabled' => true,
        ]));
    }

    private function stats(): array
    {
        return ['data_type' => 'stats', 'time_series_length' => 2, 'data' => [['id' => 'c1', 'id_data' => [['segment' => null, 'metrics' => ['impressions' => [10, 20], 'clicks' => [1, 2], 'billed_charge_local_micro' => [5500000, 1000000]]]]]]];
    }

    private function tokenResponse(array $overrides = []): array
    {
        return array_merge([
            'token_type' => 'bearer',
            'expires_in' => 7200,
            'access_token' => 'access-token-1',
            'scope' => 'ads.read offline.access',
            'refresh_token' => 'refresh-token-1',
        ], $overrides);
    }

    /** The verifier the adapter stored for this state, decrypted. */
    private function storedVerifier(string $state): string
    {
        return Crypt::decryptString((string) Cache::get('x-oauth2-pkce:'.$state));
    }

    public function test_authorization_url_sends_a_pkce_challenge_and_never_the_client_secret(): void
    {
        $url = $this->adapter()->getAuthorizationUrl('state-1', self::REDIRECT);
        $query = [];
        parse_str((string) parse_url($url, PHP_URL_QUERY), $query);

        $this->assertStringStartsWith('https://x.com/i/oauth2/authorize?', $url);
        $this->assertSame('code', $query['response_type']);
        $this->assertSame('fixture-client-id', $query['client_id']);
        $this->assertSame(self::REDIRECT, $query['redirect_uri']);
        $this->assertSame('ads.read offline.access', $query['scope']);
        $this->assertSame('state-1', $query['state']);
        $this->assertSame('S256', $query['code_challenge_method']);
        $this->assertSame(43, strlen($query['code_challenge']));
        $this->assertStringNotContainsString('fixture-client-secret', $url);
        $this->assertStringNotContainsString($this->storedVerifier('state-1'), $url);

        // The challenge is the base64url SHA-256 of the stored verifier, so X can verify it.
        $expected = rtrim(strtr(base64_encode(hash('sha256', $this->storedVerifier('state-1'), true)), '+/', '-_'), '=');
        $this->assertSame($expected, $query['code_challenge']);

        // Stored encrypted: the raw cache value never contains the verifier in clear text.
        $this->assertStringNotContainsString($this->storedVerifier('state-1'), (string) Cache::get('x-oauth2-pkce:state-1'));
    }

    public function test_code_exchange_proves_the_verifier_with_basic_auth_and_is_single_use(): void
    {
        Http::fake(['api.x.com/2/oauth2/token' => Http::response($this->tokenResponse())]);
        $a = $this->adapter();
        $a->getAuthorizationUrl('state-1', self::REDIRECT);
        $verifier = $this->storedVerifier('state-1');

        $tokens = $a->handlePkceCallback('auth-code-1', self::REDIRECT, 'state-1');

        $this->assertSame('access-token-1', $tokens['access_token']);
        $this->assertSame('refresh-token-1', $tokens['refresh_token']);
        $this->assertSame('ads.read offline.access', $tokens['scope']);
        $this->assertTrue($tokens['expires_at']->between(now()->addSeconds(7100), now()->addSeconds(7300)));

        Http::assertSent(function (Request $r) use ($verifier) {
            $body = $r->data();

            return $r->url() === 'https://api.x.com/2/oauth2/token'
                && $r->method() === 'POST'
                && $r->hasHeader('Authorization', 'Basic '.base64_encode('fixture-client-id:fixture-client-secret'))
                && ($body['grant_type'] ?? null) === 'authorization_code'
                && ($body['code'] ?? null) === 'auth-code-1'
                && ($body['redirect_uri'] ?? null) === self::REDIRECT
                && ($body['code_verifier'] ?? null) === $verifier;
        });

        // Consumed: the same state cannot be exchanged twice.
        $this->assertNull(Cache::get('x-oauth2-pkce:state-1'));
        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('expired or was already used');
        $a->handlePkceCallback('auth-code-1', self::REDIRECT, 'state-1');
    }

    public function test_a_failed_exchange_still_burns_the_verifier_and_hides_the_response_body(): void
    {
        Http::fake(['api.x.com/2/oauth2/token' => Http::response(['error' => 'invalid_grant', 'error_description' => 'Value passed for the authorization code was invalid.'], 400)]);
        $a = $this->adapter();
        $a->getAuthorizationUrl('state-2', self::REDIRECT);

        try {
            $a->handlePkceCallback('bad-code', self::REDIRECT, 'state-2');
            $this->fail('A failed exchange was accepted.');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('HTTP 400', $e->getMessage());
            $this->assertStringNotContainsString('invalid_grant', $e->getMessage());
        }
        $this->assertNull(Cache::get('x-oauth2-pkce:state-2'));
    }

    public function test_refresh_rotates_the_single_use_token_and_falls_back_when_x_sends_none(): void
    {
        Http::fake(['api.x.com/2/oauth2/token' => Http::sequence()
            ->push($this->tokenResponse(['access_token' => 'access-token-2', 'refresh_token' => 'refresh-token-2']))
            ->push($this->tokenResponse(['access_token' => 'access-token-3', 'refresh_token' => null]))]);

        $rotated = $this->adapter()->refreshToken('refresh-token-1');
        $this->assertSame('access-token-2', $rotated['access_token']);
        $this->assertSame('refresh-token-2', $rotated['refresh_token']);

        $kept = $this->adapter()->refreshToken('refresh-token-2');
        $this->assertSame('access-token-3', $kept['access_token']);
        $this->assertSame('refresh-token-2', $kept['refresh_token']);

        Http::assertSent(fn (Request $r) => ($r->data()['grant_type'] ?? null) === 'refresh_token'
            && ($r->data()['refresh_token'] ?? null) === 'refresh-token-1'
            && $r->hasHeader('Authorization', 'Basic '.base64_encode('fixture-client-id:fixture-client-secret')));
    }

    public function test_a_refused_refresh_asks_for_reconnection(): void
    {
        Http::fake(['api.x.com/2/oauth2/token' => Http::response(['error' => 'invalid_grant'], 400)]);
        $this->expectException(OAuthTokenExpiredException::class);
        $this->adapter()->refreshToken('revoked-refresh-token');
    }

    public function test_authorization_url_requires_saved_client_credentials(): void
    {
        $disabled = new XAdsAdapter(new ProviderDeveloperConfig(['app_id' => 'id', 'app_secret' => 'secret', 'is_enabled' => false]));
        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('client ID and client secret');
        $disabled->getAuthorizationUrl('s', self::REDIRECT);
    }

    public function test_callback_refuses_a_redirect_that_is_not_on_the_allowlist(): void
    {
        Http::preventStrayRequests();
        Sanctum::actingAs(User::factory()->create());
        config(['oauth.allowed_redirect_uris' => ['https://app.test/accounts']]);

        $this->getJson('/api/v1/integrations/oauth/x/redirect?redirect_uri='.urlencode('https://evil.test/accounts'))
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'REDIRECT_URI_NOT_ALLOWED');
    }

    public function test_callback_rejects_an_unknown_state_before_any_exchange(): void
    {
        Http::preventStrayRequests();
        Sanctum::actingAs(User::factory()->create());
        config(['oauth.allowed_redirect_uris' => [self::REDIRECT]]);
        ProviderDeveloperConfig::create(['provider' => 'x', 'app_id' => 'k', 'app_secret' => 's', 'is_enabled' => true]);

        $this->getJson('/api/v1/integrations/oauth/x/callback?'.http_build_query([
            'code' => 'c', 'state' => 'not-a-real-state', 'redirect_uri' => self::REDIRECT,
        ]))->assertStatus(400)->assertJsonPath('error.code', 'INVALID_OAUTH_STATE');

        Http::assertNothingSent();
    }

    public function test_full_connect_flow_uses_bearer_discovery_and_stores_encrypted_tokens(): void
    {
        Http::preventStrayRequests();
        $user = User::factory()->create();
        $other = User::factory()->create();
        Sanctum::actingAs($user);
        config(['oauth.allowed_redirect_uris' => [self::REDIRECT]]);
        ProviderDeveloperConfig::create(['provider' => 'x', 'app_id' => 'k', 'app_secret' => 's', 'is_enabled' => true]);

        Http::fake([
            'api.x.com/2/oauth2/token' => Http::response($this->tokenResponse(['access_token' => 'live-access', 'refresh_token' => 'live-refresh'])),
            '*/funding_instruments*' => Http::response(['data' => [['id' => 'f', 'currency' => 'USD']]]),
            '*/12/accounts*' => Http::response(['data' => [['id' => 'a1', 'name' => 'Fixture X', 'timezone' => 'America/New_York']]]),
        ]);

        $redirect = $this->getJson('/api/v1/integrations/oauth/x/redirect?redirect_uri='.urlencode(self::REDIRECT))->assertOk();
        $state = $redirect->json('data.state');
        $this->assertStringContainsString('code_challenge=', (string) $redirect->json('data.auth_url'));

        // Another tenant's session cannot finish this callback.
        Sanctum::actingAs($other);
        $this->getJson('/api/v1/integrations/oauth/x/callback?'.http_build_query(['code' => 'c', 'state' => $state, 'redirect_uri' => self::REDIRECT]))
            ->assertStatus(400);

        Sanctum::actingAs($user);
        $callback = $this->getJson('/api/v1/integrations/oauth/x/callback?'.http_build_query(['code' => 'c', 'state' => $state, 'redirect_uri' => self::REDIRECT]))
            ->assertOk()
            ->assertJsonPath('data.accounts.0.currency', 'USD');
        $this->assertSame('America/New_York', $callback->json('data.accounts.0.timezone'));

        $this->postJson('/api/v1/integrations/x/connect', ['selected_account_ids' => ['a1']])->assertOk();

        $acc = ConnectedAdAccount::where('provider', 'x')->firstOrFail();
        $this->assertSame('live-access', $acc->access_token);
        $this->assertSame('live-refresh', $acc->refresh_token);
        $this->assertNotNull($acc->token_expires_at);
        $this->assertStringNotContainsString('live-access', (string) $acc->getRawOriginal('access_token'));
        $this->assertStringNotContainsString('live-refresh', (string) $acc->getRawOriginal('refresh_token'));

        // Discovery authenticates with a bearer token, never an OAuth 1.0a signature.
        Http::assertSent(fn (Request $r) => str_contains($r->url(), '/12/accounts')
            && $r->hasHeader('Authorization', 'Bearer live-access'));
        Http::assertNotSent(fn (Request $r) => str_starts_with((string) ($r->header('Authorization')[0] ?? ''), 'OAuth '));
    }

    public function test_delivery_refreshes_once_on_401_and_persists_the_rotated_pair(): void
    {
        CarbonImmutable::setTestNow('2026-11-23');
        Http::preventStrayRequests();
        $statsCalls = 0;
        Http::fake(function (Request $r) use (&$statsCalls) {
            $url = $r->url();
            if (str_contains($url, 'api.x.com/2/oauth2/token')) {
                return Http::response($this->tokenResponse(['access_token' => 'fresh-access', 'refresh_token' => 'fresh-refresh']));
            }
            if (str_contains($url, 'funding_instruments')) {
                return Http::response(['data' => [['id' => 'f1', 'currency' => 'USD']]]);
            }
            if (str_contains($url, '/campaigns')) {
                return Http::response(['data' => [['id' => 'c1', 'funding_instrument_id' => 'f1']]]);
            }
            if (str_contains($url, '/stats/')) {
                $statsCalls++;

                return $statsCalls === 1
                    ? Http::response(['errors' => [['code' => 'UNAUTHORIZED_ACCESS']]], 401)
                    : Http::response($this->stats());
            }

            return Http::response([], 500);
        });

        $acc = ConnectedAdAccount::create([
            'user_id' => User::factory()->create()->id,
            'provider' => 'x',
            'external_account_id' => 'a',
            'account_name' => 'Fixture X',
            'currency' => 'USD',
            'timezone' => 'America/New_York',
            'access_token' => 'stale-access',
            'refresh_token' => 'stale-refresh',
            'status' => 'connected',
        ]);

        try {
            $report = $this->adapter()->deliveryReport($acc, '2026-10-31', '2026-11-01');
            $this->assertFalse($report['revenue_optimizer_eligible']);
            $this->assertCount(2, $report['rows']);

            $acc->refresh();
            $this->assertSame('fresh-access', $acc->access_token);
            $this->assertSame('fresh-refresh', $acc->refresh_token);
            Http::assertSent(fn (Request $r) => str_contains($r->url(), '/stats/') && $r->hasHeader('Authorization', 'Bearer fresh-access'));
            Http::assertSent(function (Request $r) {
                parse_str((string) parse_url($r->url(), PHP_URL_QUERY), $q);

                return str_contains($r->url(), '/stats/')
                    && ($q['start_time'] ?? null) === '2026-10-31T00:00:00-04:00'
                    && ($q['end_time'] ?? null) === '2026-11-02T00:00:00-05:00'
                    && ($q['granularity'] ?? null) === 'DAY';
            });
        } finally {
            CarbonImmutable::setTestNow();
        }
    }

    public function test_delivery_without_a_refresh_token_reports_the_expired_token(): void
    {
        Http::preventStrayRequests();
        Http::fake(['*/funding_instruments*' => Http::response(['errors' => []], 401)]);
        $acc = ConnectedAdAccount::create([
            'user_id' => User::factory()->create()->id,
            'provider' => 'x',
            'external_account_id' => 'a',
            'account_name' => 'Fixture X',
            'currency' => 'USD',
            'timezone' => 'America/New_York',
            'access_token' => 'stale-access',
            'refresh_token' => null,
            'status' => 'connected',
        ]);

        $this->expectException(OAuthTokenExpiredException::class);
        $this->adapter()->deliveryReport($acc, '2026-10-31', '2026-11-01');
    }

    public function test_a_legacy_oauth1_account_is_told_to_reconnect(): void
    {
        Http::preventStrayRequests();
        $acc = ConnectedAdAccount::create([
            'user_id' => User::factory()->create()->id,
            'provider' => 'x',
            'external_account_id' => 'a',
            'account_name' => 'Fixture X',
            'currency' => 'USD',
            'timezone' => 'America/New_York',
            'access_token' => json_encode(['token' => 't', 'token_secret' => 's']),
            'refresh_token' => null,
            'status' => 'connected',
        ]);

        try {
            $this->adapter()->deliveryReport($acc, '2026-10-31', '2026-11-01');
            $this->fail('A legacy OAuth 1.0a credential was accepted.');
        } catch (OAuthTokenExpiredException $e) {
            $this->assertStringContainsString('OAuth 1.0a', $e->getMessage());
        }
        Http::assertNothingSent();
    }

    public function test_parser_aligns_arrays_not_segments_and_scales_micros(): void
    {
        $r = (new XDeliveryParser)->parse($this->stats(), ['c1'], '2026-10-31', '2026-11-01', 'America/New_York', 'EUR');
        $this->assertSame('2026-11-01', $r[1]['date']);
        $this->assertSame(5.5, $r[0]['spend']);
        $this->assertSame('5.500000', $r[0]['spend_exact']);
        $this->assertSame(20, $r[1]['impressions']);
        $this->assertNull($r[0]['revenue']);
        $this->assertSame('EUR', $r[0]['currency']);
    }

    public function test_parser_rejects_null_segmented_incomplete_or_misaligned_reports(): void
    {
        foreach (['null', 'segment', 'missing', 'length', 'duplicate'] as $case) {
            $j = $this->stats();
            if ($case === 'null') {
                $j['data'][0]['id_data'][0]['metrics']['clicks'][0] = null;
            }
            if ($case === 'segment') {
                $j['data'][0]['id_data'][0]['segment'] = ['platform' => 'x'];
            }
            if ($case === 'missing') {
                $j['data'] = [];
            }
            if ($case === 'length') {
                $j['time_series_length'] = 1;
            }
            if ($case === 'duplicate') {
                $j['data'][] = $j['data'][0];
            }
            try {
                (new XDeliveryParser)->parse($j, ['c1'], '2026-10-31', '2026-11-01', 'America/New_York', 'USD');
                $this->fail('Invalid report accepted '.$case);
            } catch (RuntimeException $e) {
                $this->assertNotEmpty($e->getMessage());
            }
        }
    }
}
