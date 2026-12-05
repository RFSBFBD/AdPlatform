<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PlatformAdminTest extends TestCase
{
    use DatabaseTransactions;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
        config(['platform.admin_emails' => ['boss@example.com']]);
        $this->admin = $this->mk('boss@example.com', 'Owner');
    }

    private function mk(string $email, string $role): User
    {
        $u = User::create(['name' => $email, 'email' => $email, 'password' => 'Password123!', 'status' => 'active']);
        $u->assignRole($role);

        return $u;
    }

    public function test_only_listed_owner_reaches_admin_api(): void
    {
        $otherOwner = $this->mk('other-owner@example.com', 'Owner');
        $analyst = $this->mk('an@example.com', 'Analyst');
        foreach ([$otherOwner, $analyst] as $u) {
            Sanctum::actingAs($u);
            // Non-owners get the not-found answer, not a 403 that confirms the surface exists.
            $this->getJson('/api/v1/platform/overview')->assertStatus(404);
        }
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/platform/overview')->assertStatus(401);
        Sanctum::actingAs($this->admin);
        $this->getJson('/api/v1/platform/overview')->assertOk()->assertJsonPath('data.billing_connected', false);
        $this->getJson('/api/v1/auth/me')->assertJsonPath('data.is_platform_admin', true);
    }

    public function test_subscription_is_set_and_validated(): void
    {
        $agency = $this->mk('agency@example.com', 'Admin');
        Sanctum::actingAs($this->admin);
        $this->putJson("/api/v1/platform/agencies/{$agency->id}/subscription", ['plan' => 'gold', 'status' => 'active'])->assertStatus(422);
        $this->putJson("/api/v1/platform/agencies/{$agency->id}/subscription", ['plan' => 'starter', 'status' => 'trial'])
            ->assertOk()->assertJsonPath('data.subscription.plan', 'starter')
            ->assertJsonPath('data.subscription.max_ad_accounts', 10);
        $this->assertNotNull($agency->fresh()->subscription->trial_ends_at);
        $this->getJson('/api/v1/platform/agencies?subscription_status=trial')->assertOk()->assertJsonPath('meta.total', 1);
        $this->getJson('/api/v1/platform/agencies?q=agency@')->assertOk()->assertJsonPath('data.0.email', 'agency@example.com');
    }

    public function test_suspend_blocks_the_agency_and_protects_the_owner(): void
    {
        $agency = $this->mk('agency2@example.com', 'Admin');
        $token = $agency->createToken('t')->plainTextToken;
        Sanctum::actingAs($this->admin);
        $this->postJson("/api/v1/platform/agencies/{$agency->id}/suspend")->assertOk()->assertJsonPath('data.account_status', 'suspended');
        $this->assertSame(0, $agency->tokens()->count());
        $this->postJson("/api/v1/platform/agencies/{$this->admin->id}/suspend")->assertStatus(403);
        $this->postJson("/api/v1/platform/agencies/{$agency->id}/activate")->assertOk()->assertJsonPath('data.account_status', 'active');
    }
}
