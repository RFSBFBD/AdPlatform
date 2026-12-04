<?php

namespace Tests\Feature;

use App\Models\AgencyBranding;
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
        $c = Client::create(['user_id' => $o->id, 'name' => 'C']);
        $this->assertSame(['agency_name' => null, 'logo_url' => null, 'brand_color' => null, 'show_powered_by' => true], AgencyBranding::forClient($c));
        AgencyBranding::create(['user_id' => $o->id, 'display_name' => 'Nile Ads', 'logo_url' => 'https://x.test/a.png', 'brand_color' => '#112233', 'show_powered_by' => false]);
        $r = AgencyBranding::forClient($c->fresh());
        $this->assertSame(['Nile Ads', 'https://x.test/a.png', '#112233', false], [$r['agency_name'], $r['logo_url'], $r['brand_color'], $r['show_powered_by']]);
        $c->forceFill(['brand_color' => '#ff0000'])->save();
        $this->assertSame('#ff0000', AgencyBranding::forClient($c->fresh())['brand_color']);
    }
}
