<?php

namespace Tests\Feature;

use App\Models\AgencySubscription;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

/**
 * The 3-day trial is enforced by the API, not by a screen: once it has passed,
 * the calls the SPA makes while it loads must be refused with TRIAL_EXPIRED so
 * the app can land on /locked instead of a half-broken dashboard.
 */
class TrialLockTest extends TestCase
{
    use DatabaseTransactions;

    private const LOAD_CALLS = ['/api/v1/auth/me', '/api/v1/clients', '/api/v1/team'];

    public function test_a_past_trial_is_refused_on_every_authenticated_call_the_spa_makes_on_load(): void
    {
        // A real trial account is active; only its trial clock has run out.
        $user = User::create([
            'name' => 'Trial Tester',
            'email' => 'trial-lock-' . uniqid() . '@example.test',
            'password' => bcrypt('password123'),
            'status' => 'active',
        ]);
        $this->assertSame('active', $user->fresh()->status, 'the account under test must be an active account');
        AgencySubscription::create([
            'user_id' => $user->id,
            'plan' => 'trial',
            'status' => 'trial',
            'trial_ends_at' => now()->subHour(),
        ]);

        foreach (self::LOAD_CALLS as $path) {
            $response = $this->actingAs($user, 'sanctum')->getJson($path);

            $response->assertStatus(403)->assertJsonPath('error.code', 'TRIAL_EXPIRED');
            $this->assertSame('https://wa.me/201055370118', (string) $response->json('error.whatsapp'));
        }

        // The same account, still inside the trial, is served normally: the refusal
        // above comes from the trial clock and nothing else.
        // Restoring access is an owner action: the expired subscription and the status it
        // left behind both have to go back, exactly as the admin panel does it.
        AgencySubscription::where('user_id', $user->id)->update(['status' => 'trial', 'trial_ends_at' => now()->addDay()]);
        $user->forceFill(['status' => 'active'])->save();
        $this->actingAs($user->fresh(), 'sanctum')->getJson('/api/v1/auth/me')->assertOk();
    }

    public function test_a_canceled_or_expired_subscription_is_refused_with_the_whatsapp_route(): void
    {
        foreach (['canceled', 'expired'] as $status) {
            $user = User::create([
                'name' => 'Paid Tester',
                'email' => 'sub-lock-' . $status . '-' . uniqid() . '@example.test',
                'password' => bcrypt('password123'),
                'status' => 'active',
            ]);
            AgencySubscription::create([
                'user_id' => $user->id,
                'plan' => 'agency',
                'status' => $status,
            ]);

            $this->actingAs($user, 'sanctum')->getJson('/api/v1/auth/me')
                ->assertStatus(403)
                ->assertJsonPath('error.code', 'SUBSCRIPTION_INACTIVE')
                ->assertJsonPath('error.whatsapp', 'https://wa.me/201055370118');
        }
    }
}
