<?php

namespace Tests\Feature;

use App\Models\AgencySubscription;
use App\Models\ConnectedAdAccount;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Second round of auth checks: Google sign-in binding, the limited status token,
 * the ad-account sync permission and the ad-account disconnect answer.
 */
class AuthHardeningRound2Test extends TestCase
{
    use DatabaseTransactions;

    private const NONCE = 'abcdef0123456789abcdef0123456789abcdef01';

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
        config()->set('services.google.client_id', 'test-client-id');
        config()->set('services.google.client_secret', 'test-client-secret');
        config()->set('services.google.redirect', 'http://localhost/api/v1/auth/google/callback');
        config()->set('services.google.frontend_url', 'http://localhost:4200');
        config()->set('platform.admin_emails', ['boss@example.com']);
    }

    private function user(string $email, string $role, array $attrs = []): User
    {
        $u = User::create(array_merge(['name' => $email, 'email' => $email, 'password' => 'Password123!', 'status' => 'active'], $attrs));
        $u->forceFill(['email_verified_at' => $attrs['email_verified_at'] ?? now()])->save();
        $u->assignRole($role);
        AgencySubscription::create(['user_id' => $u->id, 'plan' => 'agency', 'status' => 'active', 'current_period_end' => now()->addMonth(), 'whatsapp' => '+201055370118']);

        return $u;
    }

    private function fakeGoogle(string $email, bool $verified = true): void
    {
        Http::fake([
            'oauth2.googleapis.com/token' => Http::response(['access_token' => 'google-access']),
            'openidconnect.googleapis.com/v1/userinfo' => Http::response(['email' => $email, 'name' => 'Person', 'email_verified' => $verified]),
        ]);
    }

    /** Runs redirect + callback with the given nonce and returns the exchange code (or null). */
    private function googleCallback(string $nonce = self::NONCE): ?string
    {
        $url = $this->getJson('/api/v1/auth/google/redirect?nonce=' . $nonce)->json('data.url');
        parse_str(parse_url((string) $url, PHP_URL_QUERY), $q);
        $location = $this->get('/api/v1/auth/google/callback?code=fake&state=' . $q['state'])->headers->get('Location');
        parse_str((string) parse_url((string) $location, PHP_URL_QUERY), $r);

        return $r['code'] ?? null;
    }

    // ---- Google login CSRF (state bound to the browser) ----

    public function test_google_redirect_refuses_a_missing_or_short_nonce(): void
    {
        $this->getJson('/api/v1/auth/google/redirect')->assertStatus(422)->assertJsonPath('error.code', 'INVALID_NONCE');
        $this->getJson('/api/v1/auth/google/redirect?nonce=short')->assertStatus(422);
    }

    public function test_google_exchange_needs_the_nonce_of_the_browser_that_started_the_flow(): void
    {
        $this->user('owner@example.com', 'Agency');
        $this->fakeGoogle('owner@example.com');

        // Someone else's browser (no nonce, wrong nonce) cannot trade the code, and the code is spent.
        $code = $this->googleCallback();
        $this->postJson('/api/v1/auth/google/exchange', ['code' => $code])->assertStatus(401);
        $this->postJson('/api/v1/auth/google/exchange', ['code' => $code, 'nonce' => self::NONCE])->assertStatus(401);

        $code = $this->googleCallback();
        $this->postJson('/api/v1/auth/google/exchange', ['code' => $code, 'nonce' => str_repeat('z', 40)])->assertStatus(401);

        // The starting browser gets its token, once.
        $code = $this->googleCallback();
        $this->postJson('/api/v1/auth/google/exchange', ['code' => $code, 'nonce' => self::NONCE])->assertOk()->assertJsonStructure(['data' => ['token']]);
        $this->postJson('/api/v1/auth/google/exchange', ['code' => $code, 'nonce' => self::NONCE])->assertStatus(401);
    }

    public function test_google_state_cannot_be_replayed(): void
    {
        $this->fakeGoogle('someone@example.com');
        $url = $this->getJson('/api/v1/auth/google/redirect?nonce=' . self::NONCE)->json('data.url');
        parse_str(parse_url((string) $url, PHP_URL_QUERY), $q);
        $this->get('/api/v1/auth/google/callback?code=fake&state=' . $q['state'])->assertRedirect();
        $this->get('/api/v1/auth/google/callback?code=fake&state=' . $q['state'])
            ->assertRedirect('http://localhost:4200/login?google_error=bad_state');
    }

    // ---- Google pre-hijack of a pending, unconfirmed account ----

    public function test_google_signin_takes_over_an_unconfirmed_pending_account_from_whoever_set_its_password(): void
    {
        $victim = User::create(['name' => 'Victim', 'email' => 'victim@example.com', 'password' => 'AttackerKnows#1', 'status' => 'pending']);
        $victim->assignRole('Agency');
        $oldToken = $victim->createToken('attacker-session')->plainTextToken;
        $this->fakeGoogle('victim@example.com');

        $code = $this->googleCallback();
        $this->postJson('/api/v1/auth/google/exchange', ['code' => $code, 'nonce' => self::NONCE])->assertOk();

        // The attacker's password and session are gone.
        $this->postJson('/api/v1/auth/login', ['email' => 'victim@example.com', 'password' => 'AttackerKnows#1'])->assertStatus(401);
        $this->assertSame(0, $victim->tokens()->where('name', 'attacker-session')->count());
        $this->assertNull($victim->fresh()->email_verified_at, 'the email code still has to confirm the address');
        $this->assertNotNull($oldToken);
    }

    public function test_google_signin_keeps_the_password_of_a_confirmed_account(): void
    {
        $this->user('real@example.com', 'Agency');
        $this->fakeGoogle('real@example.com');

        $code = $this->googleCallback();
        $this->postJson('/api/v1/auth/google/exchange', ['code' => $code, 'nonce' => self::NONCE])->assertOk();
        $this->postJson('/api/v1/auth/login', ['email' => 'real@example.com', 'password' => 'Password123!'])->assertOk();
    }

    // ---- Limited status token ----

    public function test_status_token_reads_status_but_never_becomes_a_full_session(): void
    {
        $u = User::create(['name' => 'P', 'email' => 'p@example.com', 'password' => 'Password123!', 'status' => 'pending']);
        $u->assignRole('Agency');
        AgencySubscription::create(['user_id' => $u->id, 'plan' => 'starter', 'status' => 'pending', 'whatsapp' => '+201055370118']);

        $login = $this->postJson('/api/v1/auth/login', ['email' => 'p@example.com', 'password' => 'Password123!'])->assertStatus(403);
        $status = $login->json('data.status_token');

        $this->withToken($status)->getJson('/api/v1/auth/status')->assertOk();
        $this->withToken($status)->getJson('/api/v1/clients')->assertStatus(403);

        // The owner activates the account. The old status token must not turn into a session.
        $u->forceFill(['status' => 'active'])->save();
        AgencySubscription::where('user_id', $u->id)->update(['status' => 'active']);
        $this->app['auth']->forgetGuards();
        $this->withToken($status)->getJson('/api/v1/clients')->assertStatus(403)->assertJsonPath('error.code', 'STATUS_TOKEN_ONLY');
        $this->app['auth']->forgetGuards();
        $this->withToken($status)->postJson('/api/v1/clients', ['name' => 'x'])->assertStatus(403);
        $this->app['auth']->forgetGuards();
        $this->withToken($status)->getJson('/api/v1/auth/status')->assertOk();

        // A normal login token still works.
        $full = $this->postJson('/api/v1/auth/login', ['email' => 'p@example.com', 'password' => 'Password123!'])->assertOk()->json('data.token');
        $this->app['auth']->forgetGuards();
        $this->withToken($full)->getJson('/api/v1/clients')->assertOk();
    }

    public function test_activating_an_account_revokes_its_status_tokens(): void
    {
        $admin = $this->user('boss@example.com', 'Owner');
        $u = User::create(['name' => 'P', 'email' => 'p2@example.com', 'password' => 'Password123!', 'status' => 'pending']);
        $u->assignRole('Agency');
        AgencySubscription::create(['user_id' => $u->id, 'plan' => 'starter', 'status' => 'pending', 'whatsapp' => '+201055370118']);
        $u->createToken(User::STATUS_TOKEN_NAME, [User::STATUS_TOKEN_ABILITY]);
        $u->createToken('auth_token');

        $this->withToken($admin->createToken('a')->plainTextToken)->postJson("/api/v1/platform/agencies/{$u->id}/activate")->assertOk();

        $this->assertSame(0, $u->tokens()->where('name', User::STATUS_TOKEN_NAME)->count());
        $this->assertSame(1, $u->tokens()->where('name', 'auth_token')->count());
    }

    // ---- Sync permission and disconnect answer ----

    private function adAccount(User $owner): ConnectedAdAccount
    {
        $a = new ConnectedAdAccount();
        $a->forceFill([
            'user_id' => $owner->id, 'uuid' => (string) Str::uuid(), 'provider' => 'google', 'external_account_id' => 'ext-' . Str::random(6),
            'account_name' => 'Acct', 'currency' => 'USD', 'timezone' => 'UTC', 'status' => 'active', 'access_token' => 'tok',
        ])->save();

        return $a;
    }

    public function test_viewer_cannot_trigger_a_sync_but_roles_with_sync_campaigns_can(): void
    {
        Queue::fake();
        $owner = $this->user('agency@example.com', 'Agency');
        $account = $this->adAccount($owner);
        $viewer = $this->user('viewer@example.com', 'Viewer', ['agency_owner_id' => $owner->id]);
        $analyst = $this->user('analyst@example.com', 'Analyst', ['agency_owner_id' => $owner->id]);

        $this->withToken($viewer->createToken('v')->plainTextToken)->postJson("/api/v1/ad-accounts/{$account->id}/sync")->assertStatus(403);
        $this->app['auth']->forgetGuards();
        $this->withToken($analyst->createToken('a')->plainTextToken)->postJson("/api/v1/ad-accounts/{$account->id}/sync")->assertSuccessful();
        $this->app['auth']->forgetGuards();
        $this->withToken($owner->createToken('o')->plainTextToken)->postJson("/api/v1/ad-accounts/{$account->id}/sync")->assertSuccessful();
    }

    public function test_disconnecting_another_tenants_account_answers_like_a_missing_one(): void
    {
        $a = $this->user('a-agency@example.com', 'Agency');
        $b = $this->user('b-agency@example.com', 'Agency');
        $accountOfA = $this->adAccount($a);
        $token = $b->createToken('b')->plainTextToken;

        $foreign = $this->withToken($token)->deleteJson("/api/v1/ad-accounts/{$accountOfA->id}");
        $this->app['auth']->forgetGuards();
        $missing = $this->withToken($token)->deleteJson('/api/v1/ad-accounts/999999999');

        $foreign->assertStatus(404);
        $missing->assertStatus(404);
        $this->assertSame($missing->json('error.code'), $foreign->json('error.code'));
        $this->assertDatabaseHas('connected_ad_accounts', ['id' => $accountOfA->id]);
    }
}
