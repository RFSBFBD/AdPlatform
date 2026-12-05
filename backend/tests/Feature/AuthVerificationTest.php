<?php

namespace Tests\Feature;

use App\Models\AdminInboxItem;
use App\Models\PhoneVerification;
use App\Models\User;
use App\Models\WhatsappSetting;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * The real-code path: a code is issued, checked, and the signup only goes
 * through with the token that a correct code produces.
 */
class AuthVerificationTest extends TestCase
{
    use DatabaseTransactions;

    private const PHONE = '+201055370118';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleAndPermissionSeeder::class);
        WhatsappSetting::query()->delete();
        WhatsappSetting::create(['provider' => 'none', 'test_mode' => true]);
    }

    private function settings(array $overrides = []): WhatsappSetting
    {
        $settings = WhatsappSetting::current();
        $settings->forceFill($overrides)->save();

        return $settings;
    }

    private function registerPayload(array $overrides = []): array
    {
        return array_merge([
            'name' => 'Test Agency',
            'email' => 'verify_' . uniqid() . '@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
            'whatsapp' => self::PHONE,
            'plan' => 'starter',
        ], $overrides);
    }

    public function test_code_is_issued_in_test_mode_and_a_correct_code_lets_the_signup_through(): void
    {
        $send = $this->postJson('/api/v1/auth/verification/whatsapp/send', ['whatsapp' => self::PHONE]);
        $send->assertOk()->assertJsonPath('data.delivery', 'test');
        $code = (string) $send->json('data.test_code');
        $this->assertMatchesRegularExpression('/^[0-9]{6}$/', $code);
        $this->assertDatabaseHas('phone_verifications', ['destination' => self::PHONE, 'channel' => 'whatsapp']);

        // The same number written with 00 instead of + still verifies.
        $verify = $this->postJson('/api/v1/auth/verification/whatsapp/verify', [
            'whatsapp' => '00201055370118',
            'code' => $code,
        ]);
        $verify->assertOk();
        $token = (string) $verify->json('data.verification_token');
        $this->assertNotEmpty($token);

        $payload = $this->registerPayload(['phone_token' => $token]);
        $this->postJson('/api/v1/auth/register', $payload)->assertCreated();

        $user = User::where('email', $payload['email'])->firstOrFail();
        $this->assertSame('pending', $user->status);
        $this->assertNotNull($user->subscription->whatsapp_verified_at);
        $this->assertSame(self::PHONE, $user->subscription->whatsapp);
    }

    public function test_signup_is_refused_without_a_verified_number(): void
    {
        $payload = $this->registerPayload(['phone_token' => Str::random(48)]);

        $this->postJson('/api/v1/auth/register', $payload)
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'PHONE_NOT_VERIFIED');

        $this->assertDatabaseMissing('users', ['email' => $payload['email']]);
    }

    public function test_a_verification_token_works_once(): void
    {
        $token = $this->verifiedToken();

        $first = $this->registerPayload(['phone_token' => $token]);
        $this->postJson('/api/v1/auth/register', $first)->assertCreated();

        $second = $this->registerPayload(['phone_token' => $token]);
        $this->postJson('/api/v1/auth/register', $second)
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'PHONE_NOT_VERIFIED');
    }

    public function test_wrong_codes_are_refused_and_then_locked(): void
    {
        $this->postJson('/api/v1/auth/verification/whatsapp/send', ['whatsapp' => self::PHONE])->assertOk();

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/verification/whatsapp/verify', [
                'whatsapp' => self::PHONE,
                'code' => '000000',
            ])->assertStatus(422);
        }

        $this->postJson('/api/v1/auth/verification/whatsapp/verify', [
            'whatsapp' => self::PHONE,
            'code' => '000000',
        ])->assertStatus(422)->assertJsonPath('error.code', 'CODE_NOT_ACCEPTED');
    }

    public function test_an_expired_code_is_refused(): void
    {
        $send = $this->postJson('/api/v1/auth/verification/whatsapp/send', ['whatsapp' => self::PHONE]);
        $code = (string) $send->json('data.test_code');

        PhoneVerification::query()->update(['expires_at' => now()->subMinute()]);

        $this->postJson('/api/v1/auth/verification/whatsapp/verify', ['whatsapp' => self::PHONE, 'code' => $code])
            ->assertStatus(422);
    }

    public function test_a_local_number_without_country_code_is_refused_not_guessed(): void
    {
        $this->postJson('/api/v1/auth/verification/whatsapp/send', ['whatsapp' => '01055370118'])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'INVALID_PHONE');
    }

    public function test_a_second_code_within_a_minute_is_refused(): void
    {
        $this->postJson('/api/v1/auth/verification/whatsapp/send', ['whatsapp' => self::PHONE])->assertOk();
        $this->postJson('/api/v1/auth/verification/whatsapp/send', ['whatsapp' => self::PHONE])->assertStatus(422);
    }

    public function test_without_a_provider_the_code_is_filed_for_the_owner_to_forward(): void
    {
        $this->settings(['provider' => 'none', 'test_mode' => false]);

        $res = $this->postJson('/api/v1/auth/verification/whatsapp/send', ['whatsapp' => self::PHONE]);
        $res->assertOk()->assertJsonPath('data.delivery', 'manual');

        $item = AdminInboxItem::where('type', AdminInboxItem::TYPE_VERIFICATION_CODE)->latest('id')->first();
        $this->assertNotNull($item);
        $this->assertStringContainsString(self::PHONE, $item->message);
    }

    public function test_meta_provider_is_called_with_the_configured_template(): void
    {
        $this->settings([
            'provider' => 'meta',
            'test_mode' => false,
            'meta_phone_number_id' => '123456',
            'meta_template_name' => 'qarrarat_verification',
            'meta_template_lang' => 'ar',
            'meta_access_token' => 'meta-token',
        ]);
        Http::fake(['graph.facebook.com/*' => Http::response(['messages' => [['id' => 'wamid.1']]], 200)]);

        $res = $this->postJson('/api/v1/auth/verification/whatsapp/send', ['whatsapp' => self::PHONE]);
        $res->assertOk()->assertJsonPath('data.delivery', 'sent');

        Http::assertSent(fn ($request) => str_contains($request->url(), '/123456/messages')
            && $request['template']['name'] === 'qarrarat_verification'
            && $request['to'] === '201055370118');
    }

    public function test_a_refused_provider_does_not_claim_the_code_was_sent(): void
    {
        $this->settings([
            'provider' => 'twilio',
            'test_mode' => false,
            'twilio_account_sid' => 'AC123',
            'twilio_auth_token' => 'twilio-token',
            'twilio_from' => '+15550001111',
        ]);
        Http::fake(['api.twilio.com/*' => Http::response(['message' => 'nope'], 400)]);

        $this->postJson('/api/v1/auth/verification/whatsapp/send', ['whatsapp' => self::PHONE])
            ->assertStatus(502)
            ->assertJsonPath('error.code', 'DELIVERY_FAILED');
    }

    public function test_google_signup_requires_the_code_and_then_confirms_the_email(): void
    {
        $user = User::create([
            'name' => 'Google Owner',
            'email' => 'google_' . uniqid() . '@example.com',
            'password' => Str::random(40),
            'status' => 'pending',
        ]);
        $user->assignRole('Agency');

        $this->actingAs($user, 'sanctum')->postJson('/api/v1/auth/complete-profile', [
            'name' => 'Google Owner',
            'whatsapp' => self::PHONE,
            'plan' => 'starter',
        ])->assertStatus(422);

        $profile = $this->actingAs($user, 'sanctum')->postJson('/api/v1/auth/complete-profile', [
            'name' => 'Google Owner',
            'whatsapp' => self::PHONE,
            'plan' => 'agency',
            'phone_token' => $this->verifiedToken(),
        ]);
        $profile->assertOk()->assertJsonPath('data.email_verification.delivery', 'test');

        $emailCode = (string) $profile->json('data.email_verification.test_code');
        $this->assertNotEmpty($emailCode);

        $this->actingAs($user, 'sanctum')->postJson('/api/v1/auth/verification/email/verify', ['code' => $emailCode])
            ->assertOk()
            ->assertJsonPath('data.email_verified', true);

        $this->assertNotNull($user->fresh()->email_verified_at);
        $this->assertSame('agency', $user->fresh()->subscription->plan);
        $this->assertNotNull($user->fresh()->subscription->whatsapp_verified_at);
    }

    public function test_status_is_readable_before_the_account_is_approved(): void
    {
        $user = User::create([
            'name' => 'Waiting Owner',
            'email' => 'waiting_' . uniqid() . '@example.com',
            'password' => bcrypt('password123'),
            'status' => 'pending',
        ]);
        $user->assignRole('Agency');
        \App\Models\AgencySubscription::create([
            'user_id' => $user->id,
            'plan' => 'pro',
            'status' => 'pending',
            'whatsapp' => self::PHONE,
            'whatsapp_verified_at' => now(),
        ]);

        $this->actingAs($user, 'sanctum')->getJson('/api/v1/auth/status')
            ->assertOk()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.plan', 'pro')
            ->assertJsonPath('data.whatsapp_verified', true)
            ->assertJsonPath('data.email_verified', false);

        // The platform itself stays closed until approval.
        $this->actingAs($user, 'sanctum')->getJson('/api/v1/auth/me')->assertForbidden();
    }

    public function test_pending_login_returns_a_limited_status_token(): void
    {
        $payload = $this->registerPayload(['phone_token' => $this->verifiedToken()]);
        $this->postJson('/api/v1/auth/register', $payload)->assertCreated();

        $login = $this->postJson('/api/v1/auth/login', [
            'email' => $payload['email'],
            'password' => 'password123',
        ]);
        $login->assertForbidden()->assertJsonPath('error.code', 'ACCOUNT_PENDING');

        $statusToken = (string) $login->json('data.status_token');
        $this->assertNotEmpty($statusToken);

        $this->withToken($statusToken)->getJson('/api/v1/auth/status')
            ->assertOk()
            ->assertJsonPath('data.status', 'pending');
    }

    public function test_the_owner_manages_the_sender_from_the_admin_panel(): void
    {
        $admin = User::where('email', env('ADMIN_BOOTSTRAP_EMAIL', 'admin@adplatform.local'))->firstOrFail();

        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/platform/whatsapp-settings')
            ->assertOk()
            ->assertJsonPath('data.provider', 'none');

        $this->actingAs($admin, 'sanctum')->putJson('/api/v1/platform/whatsapp-settings', [
            'provider' => 'meta',
            'test_mode' => false,
            'meta_phone_number_id' => '123456',
            'meta_template_name' => 'qarrarat_verification',
            'meta_template_lang' => 'ar',
            'meta_access_token' => 'secret-token-value',
            'code_ttl_minutes' => 10,
        ])->assertOk()->assertJsonPath('data.provider', 'meta');

        $show = $this->actingAs($admin, 'sanctum')->getJson('/api/v1/platform/whatsapp-settings');
        $show->assertOk()->assertJsonPath('data.meta_access_token_set', true);
        $this->assertStringNotContainsString('secret-token-value', json_encode($show->json()));

        $agency = User::create([
            'name' => 'Agency',
            'email' => 'agency_' . uniqid() . '@example.com',
            'password' => bcrypt('password123'),
            'status' => 'active',
        ]);
        $agency->assignRole('Agency');

        $this->actingAs($agency, 'sanctum')->getJson('/api/v1/platform/whatsapp-settings')->assertForbidden();
    }

    private function verifiedToken(string $phone = self::PHONE): string
    {
        $token = Str::random(48);
        PhoneVerification::create([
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
