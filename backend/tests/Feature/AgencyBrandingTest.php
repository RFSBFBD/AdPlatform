<?php

namespace Tests\Feature;

use App\Models\AgencyBranding;
use App\Models\AgencySubscription;
use App\Models\Client;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class AgencyBrandingTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
    }

    private function user(string $email, string $role, ?User $owner = null): User
    {
        $u = User::create(['name' => ucfirst($role), 'email' => $email, 'password' => bcrypt('password123'), 'status' => 'active', 'agency_owner_id' => $owner?->id]);
        $u->syncRoles([$role]);

        return $u;
    }

    private function as(User $u): static
    {
        $this->defaultHeaders = [];
        app('auth')->forgetGuards();

        return $this->actingAs($u, 'sanctum');
    }

    public function test_save_validates_scopes_to_the_agency_and_needs_manage_permission(): void
    {
        $o = $this->user('b-o@example.test', 'Agency');
        $o2 = $this->user('b-o2@example.test', 'Agency');
        $viewer = $this->user('b-v@example.test', 'Viewer', $o);
        $this->as($viewer)->putJson('/api/v1/agency-branding', ['display_name' => 'X'])->assertStatus(403);
        $this->as($o)->putJson('/api/v1/agency-branding', ['logo_url' => 'http://x.test/a.png'])->assertStatus(422);
        $this->as($o)->putJson('/api/v1/agency-branding', ['brand_color' => 'red'])->assertStatus(422);
        $this->as($o)->putJson('/api/v1/agency-branding', ['display_name' => '<b>Nile Ads</b>', 'logo_url' => 'https://x.test/a.png', 'brand_color' => '#112233', 'show_powered_by' => false])->assertOk()->assertJsonPath('data.display_name', 'Nile Ads');
        $this->as($viewer)->getJson('/api/v1/agency-branding')->assertOk()->assertJsonPath('data.brand_color', '#112233');
        $this->as($o2)->getJson('/api/v1/agency-branding')->assertOk()->assertJsonPath('data.display_name', null)->assertJsonPath('data.show_powered_by', true);
    }

    public function test_client_identity_wins_then_agency_identity_then_nothing_invented(): void
    {
        $o = $this->user('b-o3@example.test', 'Agency');
        // Hiding the powered-by line is a paid-plan right, so the owner needs a plan
        // that grants it before the stored value can take effect.
        AgencySubscription::create(['user_id' => $o->id, 'plan' => 'agency', 'status' => 'active']);
        $c = Client::create(['user_id' => $o->id, 'name' => 'C']);
        $this->assertSame(['agency_name' => null, 'logo_url' => null, 'brand_color' => null, 'show_powered_by' => true], AgencyBranding::forClient($c));
        AgencyBranding::create(['user_id' => $o->id, 'display_name' => 'Nile Ads', 'logo_url' => 'https://x.test/a.png', 'brand_color' => '#112233', 'show_powered_by' => false]);
        $r = AgencyBranding::forClient($c->fresh());
        $this->assertSame(['Nile Ads', 'https://x.test/a.png', '#112233', false], [$r['agency_name'], $r['logo_url'], $r['brand_color'], $r['show_powered_by']]);
        $c->forceFill(['brand_color' => '#ff0000'])->save();
        $this->assertSame('#ff0000', AgencyBranding::forClient($c->fresh())['brand_color']);
    }

    public function test_powered_by_is_forced_on_for_starter_and_hideable_for_agency_and_pro(): void
    {
        foreach (['starter' => false, 'growth' => false, 'trial' => false, 'agency' => true, 'pro' => true, 'enterprise' => true] as $plan => $canHide) {
            $o = $this->user("b-$plan@example.test", 'Agency');
            \App\Models\AgencySubscription::create(['user_id' => $o->id, 'plan' => $plan, 'status' => 'active', 'current_period_end' => now()->addYear(), 'billing_interval' => 'monthly']);
            $c = Client::create(['user_id' => $o->id, 'name' => 'C']);
            $this->as($o)->putJson('/api/v1/agency-branding', ['display_name' => 'N', 'show_powered_by' => false])->assertOk()
                ->assertJsonPath('data.can_hide_powered_by', $canHide)->assertJsonPath('data.show_powered_by', ! $canHide);
            $this->assertSame(! $canHide, AgencyBranding::forClient($c)['show_powered_by'], $plan);
        }
        // A stored "hide" on a plan that may not hide it (e.g. after a downgrade) is ignored on client pages.
        $o = $this->user('b-down@example.test', 'Agency');
        \App\Models\AgencySubscription::create(['user_id' => $o->id, 'plan' => 'agency', 'status' => 'active', 'current_period_end' => now()->addYear(), 'billing_interval' => 'monthly']);
        $c = Client::create(['user_id' => $o->id, 'name' => 'C']);
        AgencyBranding::create(['user_id' => $o->id, 'show_powered_by' => false]);
        $this->assertFalse(AgencyBranding::forClient($c)['show_powered_by']);
        $o->subscription()->update(['plan' => 'starter']);
        $this->assertTrue(AgencyBranding::forClient($c->fresh())['show_powered_by']);
    }
}
