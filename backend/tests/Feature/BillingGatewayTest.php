<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

/**
 * The money switch: with no gateway chosen the platform refuses every payment action with a code,
 * and no checkout can be created by accident.
 */
class BillingGatewayTest extends TestCase
{
    use DatabaseTransactions;

    private function agency(): User
    {
        (new RoleAndPermissionSeeder)->run();
        $user = User::factory()->create();
        $user->assignRole('Agency');

        return $user;
    }

    public function test_the_switch_reports_manual_activation_by_default(): void
    {
        $user = $this->agency();

        $response = $this->actingAs($user, 'sanctum')->getJson('/api/v1/billing/gateway')->assertOk();

        $this->assertFalse($response->json('data.online_enabled'));
        $this->assertSame('none', $response->json('data.driver'));
        $this->assertFalse($response->json('data.configured'));
        $this->assertSame(['none', 'paymob', 'fawry', 'stripe'], array_column($response->json('data.gateways'), 'key'));
    }

    public function test_checkout_is_refused_while_online_billing_is_off(): void
    {
        $user = $this->agency();

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/billing/checkout', ['plan' => 'pro'])
            ->assertStatus(503)
            ->assertJsonPath('error.code', 'billing_online_disabled');
    }

    public function test_checkout_is_refused_when_the_gateway_has_no_credentials(): void
    {
        config(['billing.enabled' => true, 'billing.gateway' => 'paymob']);
        $user = $this->agency();

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/billing/checkout', ['plan' => 'pro'])
            ->assertStatus(503)
            ->assertJsonPath('error.code', 'billing_gateway_not_configured');
    }

    public function test_a_configured_but_unimplemented_gateway_refuses_instead_of_inventing_a_checkout(): void
    {
        config([
            'billing.enabled' => true,
            'billing.gateway' => 'paymob',
            'billing.gateways.paymob.required_env' => [],
        ]);
        $user = $this->agency();

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/billing/checkout', ['plan' => 'pro'])
            ->assertStatus(503)
            ->assertJsonPath('error.code', 'billing_gateway_not_implemented');
    }

    public function test_a_webhook_for_an_unconfigured_gateway_is_recorded_and_rejected(): void
    {
        $this->postJson('/api/v1/billing/webhook/paymob', ['type' => 'payment', 'reference' => 'abc'])
            ->assertStatus(400)
            ->assertJsonPath('error.code', 'billing_gateway_not_configured');

        $this->assertDatabaseHas('billing_events', ['driver' => 'paymob', 'verified' => false, 'status' => 'rejected']);
    }

    public function test_a_viewer_cannot_start_a_checkout(): void
    {
        config(['billing.enabled' => true]);
        $this->agency();
        $viewer = User::factory()->create();
        $viewer->assignRole('Viewer');

        $this->actingAs($viewer, 'sanctum')
            ->postJson('/api/v1/billing/checkout', ['plan' => 'pro'])
            ->assertForbidden();
    }
}
