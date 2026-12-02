<?php

namespace Tests\Feature;

use App\Models\AgencySubscription;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class SelfSignupTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleAndPermissionSeeder::class);
    }

    private function platformAdmin(): User
    {
        $admin = User::create([
            'name' => 'Platform Owner',
            'email' => env('ADMIN_BOOTSTRAP_EMAIL', 'admin@adplatform.local'),
            'password' => bcrypt('owner-pass-123'),
            'status' => 'active',
        ]);
        $admin->assignRole('Owner');

        return $admin;
    }

    private function registerPayload(array $overrides = []): array
    {
        return array_merge([
            'name' => 'Test Agency',
            'email' => 'agency_' . uniqid() . '@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
            'whatsapp' => '+201055370118',
            'plan' => 'starter',
        ], $overrides);
    }

    public function test_register_creates_pending_user_and_subscription_without_token(): void
    {
        $res = $this->postJson('/api/v1/auth/register', $this->registerPayload());

        $res->assertCreated()->assertJsonMissing(['token']);
        $user = User::where('email', $this->registerPayload()['email'])->firstOrFail();
        $this->assertSame('pending', $user->status);
        $this->assertTrue($user->hasRole('Agency'));
        $sub = $user->subscription;
        $this->assertNotNull($sub);
        $this->assertSame('pending', $sub->status);
        $this->assertSame('starter', $sub->plan);
        $this->assertSame('+201055370118', $sub->whatsapp);
    }

    public function test_register_requires_whatsapp_and_valid_plan(): void
    {
        $this->postJson('/api/v1/auth/register', $this->registerPayload(['whatsapp' => null]))->assertStatus(422);
        $this->postJson('/api/v1/auth/register', $this->registerPayload(['plan' => 'gold']))->assertStatus(422);
        $this->postJson('/api/v1/auth/register', $this->registerPayload(['whatsapp' => 'abc']))->assertStatus(422);
    }

    public function test_pending_user_cannot_login(): void
    {
        $this->postJson('/api/v1/auth/register', $this->registerPayload());

        $res = $this->postJson('/api/v1/auth/login', [
            'email' => $this->registerPayload()['email'],
            'password' => 'password123',
        ]);

        $res->assertForbidden()->assertJsonPath('error.code', 'ACCOUNT_PENDING');
    }

    public function test_owner_activation_sets_period_end_and_user_can_login(): void
    {
        $this->postJson('/api/v1/auth/register', $this->registerPayload());
        $user = User::where('email', $this->registerPayload()['email'])->firstOrFail();
        $admin = $this->platformAdmin();
        $periodEnd = now()->addMonths(3)->toIso8601String();

        $res = $this->actingAs($admin, 'sanctum')->putJson("/api/v1/platform/agencies/{$user->id}/subscription", [
            'plan' => 'starter',
            'status' => 'active',
            'current_period_end' => $periodEnd,
        ]);

        $res->assertOk();
        $this->assertSame('active', $user->fresh()->status);

        $login = $this->postJson('/api/v1/auth/login', [
            'email' => $this->registerPayload()['email'],
            'password' => 'password123',
        ]);
        $login->assertOk()->assertJsonPath('success', true);
    }

    public function test_expired_subscription_blocks_login_and_tokens(): void
    {
        $this->postJson('/api/v1/auth/register', $this->registerPayload());
        $user = User::where('email', $this->registerPayload()['email'])->firstOrFail();
        $user->update(['status' => 'active']);
        $user->subscription->update([
            'status' => 'active',
            'current_period_end' => now()->subDay(),
        ]);

        $login = $this->postJson('/api/v1/auth/login', [
            'email' => $this->registerPayload()['email'],
            'password' => 'password123',
        ]);
        $login->assertForbidden()->assertJsonPath('error.code', 'SUBSCRIPTION_EXPIRED');
        $this->assertSame('expired', $user->fresh()->subscription->status);

        // An already-issued token stops working on the next request too.
        $user->subscription->update(['status' => 'active', 'current_period_end' => now()->subHour()]);
        $token = $user->createToken('t')->plainTextToken;
        $this->withToken($token)->getJson('/api/v1/auth/me')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'SUBSCRIPTION_EXPIRED');
    }

    public function test_legacy_user_without_subscription_is_unaffected(): void
    {
        $user = User::create([
            'name' => 'Legacy Owner',
            'email' => 'legacy_' . uniqid() . '@example.com',
            'password' => bcrypt('password123'),
            'status' => 'active',
        ]);
        $user->assignRole('Owner');

        $this->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => 'password123'])
            ->assertOk()->assertJsonPath('success', true);
    }

    public function test_self_signup_agency_cannot_manage_users(): void
    {
        $this->postJson('/api/v1/auth/register', $this->registerPayload());
        $user = User::where('email', $this->registerPayload()['email'])->firstOrFail();
        $user->update(['status' => 'active']);

        $this->actingAs($user, 'sanctum')->getJson('/api/v1/users')->assertForbidden();
    }

    public function test_pending_agency_appears_with_whatsapp_in_admin_list(): void
    {
        $this->postJson('/api/v1/auth/register', $this->registerPayload());
        $admin = $this->platformAdmin();

        $res = $this->actingAs($admin, 'sanctum')->getJson('/api/v1/platform/agencies?subscription_status=pending');

        $res->assertOk();
        $row = collect($res->json('data'))->firstWhere('email', $this->registerPayload()['email']);
        $this->assertNotNull($row);
        $this->assertSame('+201055370118', $row['subscription']['whatsapp']);
        $this->assertSame('pending', $row['subscription']['status']);
    }
}
