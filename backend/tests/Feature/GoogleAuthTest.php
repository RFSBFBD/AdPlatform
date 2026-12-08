<?php

namespace Tests\Feature;

use App\Models\AgencySubscription;
use App\Models\VerificationCode;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

class GoogleAuthTest extends TestCase
{
    use DatabaseTransactions;

    /** The browser nonce the SPA keeps in its own tab (32+ chars). */
    private const NONCE = 'abcdef0123456789abcdef0123456789abcdef01';

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
        config()->set('services.google.client_id', 'test-client-id');
        config()->set('services.google.client_secret', 'test-client-secret');
        config()->set('services.google.redirect', 'http://localhost/api/v1/auth/google/callback');
        config()->set('services.google.frontend_url', 'http://localhost:4200');
    }

    public function test_redirect_returns_google_consent_url(): void
    {
        $this->getJson('/api/v1/auth/google/redirect?nonce=' . self::NONCE)
            ->assertOk()
            ->assertJson(['success' => true])
            ->assertJsonStructure(['data' => ['url']]);
    }

    public function test_callback_creates_pending_owner_and_exchange_issues_token_once(): void
    {
        Http::fake([
            'oauth2.googleapis.com/token' => Http::response(['access_token' => 'google-access']),
            'openidconnect.googleapis.com/v1/userinfo' => Http::response([
                'email' => 'newowner@example.com',
                'name' => 'New Owner',
                // The callback refuses an identity whose mailbox Google has not verified.
                'email_verified' => true,
            ]),
        ]);

        // Grab a valid state through the redirect endpoint.
        $url = $this->getJson('/api/v1/auth/google/redirect?nonce=' . self::NONCE)->json('data.url');
        parse_str(parse_url($url, PHP_URL_QUERY), $query);
        $state = $query['state'];

        $response = $this->get('/api/v1/auth/google/callback?code=fake-code&state=' . $state);
        $response->assertRedirect();
        $target = $response->headers->get('Location');
        $this->assertStringStartsWith('http://localhost:4200/auth/google?code=', $target);

        parse_str(parse_url($target, PHP_URL_QUERY), $redirectQuery);
        $exchangeCode = $redirectQuery['code'];

        $this->assertDatabaseHas('users', ['email' => 'newowner@example.com', 'status' => 'pending']);
        // The callback only proves the Google identity. The subscription row, and with
        // it the plan the owner picks, is written when the profile form is completed.
        $this->assertDatabaseMissing('agency_subscriptions', ['user_id' => \App\Models\User::where('email', 'newowner@example.com')->value('id')]);

        $exchange = $this->postJson('/api/v1/auth/google/exchange', ['code' => $exchangeCode, 'nonce' => self::NONCE]);
        $exchange->assertOk()
            ->assertJson(['success' => true, 'data' => ['profile_complete' => false]])
            ->assertJsonStructure(['data' => ['token']]);

        // One-time only.
        $this->postJson('/api/v1/auth/google/exchange', ['code' => $exchangeCode, 'nonce' => self::NONCE])->assertStatus(401);
    }

    public function test_the_mailbox_code_goes_out_at_sign_up_not_after_the_profile_form(): void
    {
        Http::fake([
            'oauth2.googleapis.com/token' => Http::response(['access_token' => 'google-access']),
            'openidconnect.googleapis.com/v1/userinfo' => Http::response([
                'email' => 'earlycode@example.com',
                'name' => 'Early Code',
                'email_verified' => true,
            ]),
        ]);

        $url = $this->getJson('/api/v1/auth/google/redirect?nonce=' . self::NONCE)->json('data.url');
        parse_str(parse_url($url, PHP_URL_QUERY), $query);

        $target = $this->get('/api/v1/auth/google/callback?code=fake-code&state=' . $query['state'])
            ->headers->get('Location');
        parse_str(parse_url($target, PHP_URL_QUERY), $redirectQuery);

        // The code exists as soon as the account does, before any profile details.
        $this->assertDatabaseHas('verification_codes', [
            'channel' => 'email',
            'destination' => 'earlycode@example.com',
            'purpose' => 'signup',
        ]);

        $exchange = $this->postJson('/api/v1/auth/google/exchange', ['code' => $redirectQuery['code'], 'nonce' => self::NONCE]);
        $exchange->assertOk();
        $this->assertNotNull($exchange->json('data.email_verification'));

        // The profile step does not send a second code while the first one is still live.
        $user = User::where('email', 'earlycode@example.com')->firstOrFail();
        $before = VerificationCode::where('destination', 'earlycode@example.com')->count();

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/auth/complete-profile', [
                'name' => 'Early Code Agency',
                'whatsapp' => '+201055370118',
                'plan' => 'starter',
            ])
            ->assertOk();

        $this->assertSame($before, VerificationCode::where('destination', 'earlycode@example.com')->count());
    }

    public function test_callback_with_bad_state_is_rejected(): void
    {
        $response = $this->get('/api/v1/auth/google/callback?code=x&state=wrong');
        $response->assertRedirect('http://localhost:4200/login?google_error=bad_state');
    }

    public function test_complete_profile_fills_data_while_pending(): void
    {
        $user = User::factory()->create(['status' => 'pending']);
        AgencySubscription::create(['user_id' => $user->id, 'plan' => 'starter', 'status' => 'pending']);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/auth/complete-profile', [
                'name' => 'Owner Name',
                'whatsapp' => '+201055370118',
                'plan' => 'agency',
            ])
            ->assertOk()
            ->assertJson(['success' => true]);

        $this->assertSame('Owner Name', $user->fresh()->name);
        $this->assertSame('agency', AgencySubscription::where('user_id', $user->id)->first()->plan);
        $this->assertSame('+201055370118', AgencySubscription::where('user_id', $user->id)->first()->whatsapp);
    }

    private function verifiedPhoneToken(string $phone = '+201055370118'): string
    {
        $token = Str::random(48);
        VerificationCode::create([
            'channel' => 'whatsapp',
            'destination' => $phone,
            'purpose' => 'signup',
            'code_hash' => bcrypt('123456'),
            'expires_at' => now()->addMinutes(10),
            'verified_at' => now(),
            'token_hash' => hash('sha256', $token),
            'token_expires_at' => now()->addMinutes(30),
            'delivery_status' => 'test',
        ]);

        return $token;
    }
}
