<?php

namespace Tests\Feature;

use App\Exceptions\SocialNotConfiguredException;
use App\Models\SocialAccount;
use App\Models\SocialPost;
use App\Models\User;
use App\Services\Social\SocialConnectorManager;
use App\Services\Social\SocialOAuthService;
use App\Services\Social\SocialTokenRefresher;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * The organic connect flow for X: the sign-in address, the code exchange, the refresh, and every
 * way the provider or the caller can refuse. Nothing here touches the live API.
 */
class SocialOAuthTest extends TestCase
{
    use DatabaseTransactions;

    private const RETURN_URI = 'https://qarrarat.pages.dev/accounts';

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder)->run();
        $this->owner = User::factory()->create();
        $this->owner->assignRole('Owner');

        config([
            'oauth.allowed_redirect_uris' => [self::RETURN_URI],
            'social.oauth.x' => [
                'authorize_url' => 'https://x.com/i/oauth2/authorize',
                'token_url' => 'https://api.x.com/2/oauth2/token',
                'client_id' => 'client-id-test',
                'client_secret' => 'client-secret-test',
                'scopes' => ['tweet.read', 'tweet.write', 'users.read', 'offline.access'],
                'pkce' => true,
                'client_auth' => 'basic',
                'profile' => [
                    'url' => 'https://api.x.com/2/users/me',
                    'id' => 'data.id',
                    'name' => 'data.name',
                    'handle' => 'data.username',
                ],
            ],
        ]);
    }

    private function fakeProvider(): void
    {
        Http::fake([
            'api.x.com/2/oauth2/token' => Http::response([
                'token_type' => 'bearer',
                'access_token' => 'tok-live-1',
                'refresh_token' => 'ref-live-1',
                'expires_in' => 7200,
                'scope' => 'tweet.read tweet.write users.read offline.access',
            ], 200),
            'api.x.com/2/users/me*' => Http::response([
                'data' => ['id' => '2244994945', 'name' => 'Qarrarat', 'username' => 'qarrarat'],
            ], 200),
        ]);
    }

    private function startFlow(): array
    {
        $response = $this->actingAs($this->owner, 'sanctum')
            ->getJson('/api/v1/social/oauth/x/redirect?redirect_uri='.urlencode(self::RETURN_URI))
            ->assertOk()
            ->assertJsonPath('success', true);

        return $response->json('data');
    }

    public function test_the_sign_in_address_carries_state_and_an_s256_challenge(): void
    {
        $data = $this->startFlow();

        $this->assertSame('x', $data['provider']);
        $this->assertNotEmpty($data['state']);

        $query = [];
        parse_str((string) parse_url($data['auth_url'], PHP_URL_QUERY), $query);

        $this->assertStringStartsWith('https://x.com/i/oauth2/authorize?', $data['auth_url']);
        $this->assertSame('code', $query['response_type']);
        $this->assertSame('client-id-test', $query['client_id']);
        $this->assertSame(self::RETURN_URI, $query['redirect_uri']);
        $this->assertSame($data['state'], $query['state']);
        $this->assertSame('S256', $query['code_challenge_method']);
        $this->assertSame(43, strlen($query['code_challenge']));
        $this->assertStringContainsString('offline.access', $query['scope']);
        $this->assertStringContainsString('tweet.write', $query['scope']);
        // The verifier itself never travels to the provider or the browser.
        $this->assertArrayNotHasKey('code_verifier', $query);
    }

    public function test_a_return_address_that_is_not_allowed_never_starts_a_flow(): void
    {
        $this->actingAs($this->owner, 'sanctum')
            ->getJson('/api/v1/social/oauth/x/redirect?redirect_uri='.urlencode('https://evil.example/accounts'))
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'redirect_not_allowed');

        Http::assertNothingSent();
    }

    public function test_a_provider_without_a_client_id_refuses_instead_of_opening_a_flow(): void
    {
        config(['social.oauth.x.client_id' => null]);

        $this->actingAs($this->owner, 'sanctum')
            ->getJson('/api/v1/social/oauth/x/redirect?redirect_uri='.urlencode(self::RETURN_URI))
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'provider_not_configured')
            ->assertJsonMissingPath('data.auth_url');
    }

    public function test_an_unknown_provider_is_refused(): void
    {
        $this->actingAs($this->owner, 'sanctum')
            ->getJson('/api/v1/social/oauth/myspace/redirect?redirect_uri='.urlencode(self::RETURN_URI))
            ->assertStatus(404)
            ->assertJsonPath('error.code', 'unknown_provider');
    }

    public function test_the_code_is_exchanged_with_its_verifier_and_the_token_is_stored_encrypted(): void
    {
        $this->fakeProvider();
        $flow = $this->startFlow();

        $this->actingAs($this->owner, 'sanctum')
            ->getJson('/api/v1/social/oauth/x/callback?'.http_build_query([
                'code' => 'code-abc',
                'state' => $flow['state'],
                'redirect_uri' => self::RETURN_URI,
            ]))
            ->assertCreated()
            ->assertJsonPath('data.account.provider', 'x')
            ->assertJsonPath('data.account.provider_account_id', '2244994945')
            ->assertJsonPath('data.account.handle', 'qarrarat')
            ->assertJsonPath('data.account.status', SocialAccount::STATUS_CONNECTED)
            ->assertJsonMissingPath('data.account.access_token')
            ->assertJsonMissingPath('data.account.refresh_token');

        // The exchange presented the verifier whose S256 hash was in the sign-in address.
        Http::assertSent(function ($request) {
            if (! str_contains($request->url(), '/2/oauth2/token')) {
                return false;
            }
            $data = $request->data();

            return ($data['grant_type'] ?? null) === 'authorization_code'
                && ($data['code'] ?? null) === 'code-abc'
                && ($data['redirect_uri'] ?? null) === self::RETURN_URI
                && strlen((string) ($data['code_verifier'] ?? '')) === 64;
        });

        $account = SocialAccount::where('provider', 'x')->firstOrFail();
        $this->assertSame('tok-live-1', $account->access_token);
        $this->assertSame('ref-live-1', $account->refresh_token);
        $this->assertNotNull($account->token_expires_at);
        $this->assertTrue($account->token_expires_at->isFuture());

        // At rest the token is ciphertext, not the provider's string.
        $raw = (string) DB::table('social_accounts')->where('id', $account->id)->value('access_token');
        $this->assertNotSame('', $raw);
        $this->assertStringNotContainsString('tok-live-1', $raw);
        $this->assertStringNotContainsString('ref-live-1', (string) DB::table('social_accounts')->where('id', $account->id)->value('refresh_token'));
    }

    public function test_a_state_cannot_be_used_twice(): void
    {
        $this->fakeProvider();
        $flow = $this->startFlow();

        $url = '/api/v1/social/oauth/x/callback?'.http_build_query([
            'code' => 'code-abc',
            'state' => $flow['state'],
            'redirect_uri' => self::RETURN_URI,
        ]);

        $this->actingAs($this->owner, 'sanctum')->getJson($url)->assertCreated();
        $this->actingAs($this->owner, 'sanctum')->getJson($url)->assertStatus(400)->assertJsonPath('error.code', 'invalid_state');
    }

    public function test_a_state_this_workspace_never_started_is_refused_without_calling_the_provider(): void
    {
        Http::fake();

        $this->actingAs($this->owner, 'sanctum')
            ->getJson('/api/v1/social/oauth/x/callback?'.http_build_query([
                'code' => 'code-abc',
                'state' => 'made-up-state',
                'redirect_uri' => self::RETURN_URI,
            ]))
            ->assertStatus(400)
            ->assertJsonPath('error.code', 'invalid_state');

        Http::assertNothingSent();
        $this->assertSame(0, SocialAccount::count());
    }

    public function test_a_provider_error_is_reported_without_echoing_its_body(): void
    {
        Http::fake([
            'api.x.com/2/oauth2/token' => Http::response([
                'error' => 'invalid_client',
                'error_description' => 'client-secret-test is not valid for code code-abc',
            ], 400),
        ]);

        $flow = $this->startFlow();

        $response = $this->actingAs($this->owner, 'sanctum')
            ->getJson('/api/v1/social/oauth/x/callback?'.http_build_query([
                'code' => 'code-abc',
                'state' => $flow['state'],
                'redirect_uri' => self::RETURN_URI,
            ]))
            ->assertStatus(502)
            ->assertJsonPath('error.code', 'provider_rejected');

        $message = (string) $response->json('error.message');
        $this->assertStringNotContainsString('client-secret-test', $message);
        $this->assertStringNotContainsString('code-abc', $message);
        $this->assertSame(0, SocialAccount::count());
    }

    private function connectedAccount(array $overrides = []): SocialAccount
    {
        return SocialAccount::create(array_merge([
            'user_id' => $this->owner->tenantId(),
            'provider' => 'x',
            'provider_account_id' => '2244994945',
            'name' => 'Qarrarat',
            'handle' => 'qarrarat',
            'access_token' => 'tok-old',
            'refresh_token' => 'ref-old',
            'token_expires_at' => now()->addMinute(),
            'capabilities' => ['publish' => true],
            'status' => SocialAccount::STATUS_CONNECTED,
        ], $overrides));
    }

    public function test_a_token_about_to_expire_is_refreshed_and_the_old_refresh_token_survives(): void
    {
        Http::fake([
            'api.x.com/2/oauth2/token' => Http::response([
                'token_type' => 'bearer',
                'access_token' => 'tok-new-2',
                'expires_in' => 7200,
            ], 200),
        ]);

        $account = $this->connectedAccount();
        $fresh = app(SocialTokenRefresher::class)->ensureFresh($account);

        $this->assertSame('tok-new-2', $fresh->access_token);
        $this->assertSame('ref-old', $fresh->refresh_token);
        $this->assertSame(SocialAccount::STATUS_CONNECTED, $fresh->status);
        $this->assertTrue($fresh->token_expires_at->isFuture());

        Http::assertSent(fn ($request) => str_contains($request->url(), '/2/oauth2/token')
            && ($request->data()['grant_type'] ?? null) === 'refresh_token'
            && ($request->data()['refresh_token'] ?? null) === 'ref-old');
    }

    public function test_a_token_that_is_still_good_is_not_refreshed(): void
    {
        Http::fake();

        $account = $this->connectedAccount(['token_expires_at' => now()->addHour()]);
        $same = app(SocialTokenRefresher::class)->ensureFresh($account);

        $this->assertSame('tok-old', $same->access_token);
        Http::assertNothingSent();
    }

    public function test_a_refused_refresh_marks_the_account_expired(): void
    {
        Http::fake([
            'api.x.com/2/oauth2/token' => Http::response(['error' => 'invalid_grant'], 400),
        ]);

        $account = $this->connectedAccount();
        $after = app(SocialTokenRefresher::class)->ensureFresh($account);

        $this->assertSame(SocialAccount::STATUS_EXPIRED, $after->status);
        $this->assertSame(SocialAccount::STATUS_EXPIRED, $account->fresh()->status);
        $this->assertSame('tok-old', $after->access_token);
    }

    public function test_an_account_with_no_refresh_token_is_marked_expired_without_a_call(): void
    {
        Http::fake();

        $account = $this->connectedAccount(['refresh_token' => null]);
        $after = app(SocialTokenRefresher::class)->ensureFresh($account);

        $this->assertSame(SocialAccount::STATUS_EXPIRED, $after->status);
        Http::assertNothingSent();
    }

    public function test_an_expired_account_cannot_publish_and_says_it_needs_reconnecting(): void
    {
        Http::fake();

        $account = $this->connectedAccount([
            'refresh_token' => null,
            'token_expires_at' => now()->subMinute(),
        ]);

        $post = SocialPost::create([
            'user_id' => $this->owner->tenantId(),
            'created_by' => $this->owner->id,
            'title' => 'منشور',
            'body' => 'نص',
            'status' => SocialPost::STATUS_APPROVED,
            'ai_mode' => SocialPost::AI_SUGGEST,
        ]);

        $this->expectException(SocialNotConfiguredException::class);
        $this->expectExceptionMessageMatches('/connect(ed)? again/i');

        app(SocialConnectorManager::class)->connector('x')->publish($account, $post);
    }

    public function test_the_callback_requires_the_managing_permission(): void
    {
        $viewer = User::factory()->create();
        $viewer->assignRole('Viewer');

        $this->actingAs($viewer, 'sanctum')
            ->getJson('/api/v1/social/oauth/x/redirect?redirect_uri='.urlencode(self::RETURN_URI))
            ->assertForbidden();
    }

    public function test_the_challenge_matches_the_verifier_it_was_built_from(): void
    {
        $verifier = str_repeat('a', 64);
        $expected = rtrim(strtr(base64_encode(hash('sha256', $verifier, true)), '+/', '-_'), '=');

        $this->assertSame($expected, SocialOAuthService::challenge($verifier));
        $this->assertSame(43, strlen($expected));
    }
}
