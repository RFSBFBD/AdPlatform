<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\Advertising\OAuthManager;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/**
 * The return leg of a platform connection. The provider sends the browser to this API, not to the app,
 * so the authorization code is exchanged on the server and never appears in the app's URL or state.
 */
class OAuthHandoffTest extends TestCase
{
    use DatabaseTransactions;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder)->run();
        $this->owner = User::factory()->create();
        $this->owner->assignRole('Owner');
        config([
            'advertising.fake_provider' => true,
            'oauth.frontend_url' => 'https://app.example.test',
        ]);
    }

    public function test_the_authorize_url_sends_the_provider_back_to_this_api(): void
    {
        $res = $this->actingAs($this->owner, 'sanctum')
            ->getJson('/api/v1/integrations/oauth/meta/redirect')
            ->assertOk();

        $authUrl = $res->json('data.auth_url');
        parse_str((string) parse_url($authUrl, PHP_URL_QUERY), $q);

        $this->assertStringContainsString('/api/v1/integrations/oauth/meta/callback', (string) $q['redirect_uri']);
        $this->assertStringNotContainsString('app.example.test/accounts', (string) $q['redirect_uri']);
    }

    public function test_a_caller_supplied_redirect_uri_outside_the_allowlist_is_refused(): void
    {
        config(['oauth.allowed_redirect_uris' => ['https://app.example.test/accounts']]);

        $this->actingAs($this->owner, 'sanctum')
            ->getJson('/api/v1/integrations/oauth/meta/redirect?redirect_uri='.urlencode('https://evil.example/steal'))
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'REDIRECT_URI_NOT_ALLOWED');
    }

    public function test_a_good_code_is_exchanged_on_the_server_and_the_app_only_gets_a_flag(): void
    {
        $state = app(OAuthManager::class)->generateState('meta', $this->owner->tenantId());

        $res = $this->get('/api/v1/integrations/oauth/meta/callback?state='.$state.'&code=good-code');

        $res->assertRedirect('https://app.example.test/accounts?oauth=connected&provider=meta');
        $this->assertStringNotContainsString('code=', (string) $res->headers->get('Location'));
        $this->assertStringNotContainsString('token', (string) $res->headers->get('Location'));

        $cached = Cache::get("discovered_accounts:meta:{$this->owner->tenantId()}");
        $this->assertIsString($cached);
        $payload = json_decode(\Illuminate\Support\Facades\Crypt::decryptString($cached), true);
        $this->assertSame('fake-access-token', $payload['token_data']['access_token']);
        $this->assertSame('fake-meta-1', $payload['accounts'][0]['external_account_id']);
    }

    public function test_an_unknown_state_goes_back_with_an_error_and_nothing_is_cached(): void
    {
        $res = $this->get('/api/v1/integrations/oauth/meta/callback?state=nonsense&code=good-code');

        $res->assertRedirect('https://app.example.test/accounts?oauth=error&provider=meta&reason=state');
        $this->assertNull(Cache::get("discovered_accounts:meta:{$this->owner->tenantId()}"));
    }

    public function test_a_provider_refusal_does_not_leak_into_the_redirect(): void
    {
        $state = app(OAuthManager::class)->generateState('meta', $this->owner->tenantId());

        $this->get('/api/v1/integrations/oauth/meta/callback?state='.$state.'&code=bad-code')
            ->assertRedirect('https://app.example.test/accounts?oauth=error&provider=meta&reason=provider');
    }

    public function test_the_discovered_accounts_are_readable_by_their_owner_only(): void
    {
        $state = app(OAuthManager::class)->generateState('meta', $this->owner->tenantId());
        $this->get('/api/v1/integrations/oauth/meta/callback?state='.$state.'&code=good-code');

        $this->getJson('/api/v1/integrations/meta/discovered')->assertStatus(401);

        $this->actingAs($this->owner, 'sanctum')
            ->getJson('/api/v1/integrations/meta/discovered')
            ->assertOk()
            ->assertJsonPath('data.accounts.0.external_account_id', 'fake-meta-1');

        $stranger = User::factory()->create();
        $this->actingAs($stranger, 'sanctum')
            ->getJson('/api/v1/integrations/meta/discovered')
            ->assertStatus(404);
    }
}
