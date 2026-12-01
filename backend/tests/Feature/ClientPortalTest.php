<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\ClientPortalLink;
use App\Models\ConnectedAdAccount;
use App\Models\PerformanceMetric;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class ClientPortalTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
    }

    private function user(string $email, string $role): User
    {
        $u = User::firstOrCreate(['email' => $email], ['name' => 'U', 'password' => bcrypt('password123'), 'status' => 'active']);
        $u->syncRoles([$role]);

        return $u;
    }

    private function acct(User $u, string $p, string $ext, ?int $client): ConnectedAdAccount
    {
        return ConnectedAdAccount::create(['user_id' => $u->id, 'client_id' => $client, 'provider' => $p, 'external_account_id' => $ext, 'account_name' => "Secret name $ext", 'currency' => 'USD', 'timezone' => 'UTC', 'access_token' => 't', 'status' => 'active']);
    }

    private function row(ConnectedAdAccount $a, string $date, float $spend, float $val, string $cur = 'USD'): void
    {
        PerformanceMetric::create(['metadata'=>['outcome_contract'=>['version'=>'source-outcomes-1','provider'=>$a->provider,'count_metric'=>'synthetic-purchase','value_metric'=>'synthetic-purchase-value','attribution_basis'=>'synthetic-only','value_truth'=>'provider_reported_not_verified_sales','cross_source_equivalence'=>false],'normalization_version'=>'strict-operands-1','account_metadata_source'=>'provider-discovery-explicit-1','metric_definition'=>['version'=>'meta-pixel-purchase-1','normalization'=>'strict-meta-operands-1','account_metadata_source'=>'meta-discovery-explicit-1','conversion'=>'offsite_conversion.fb_pixel_purchase','value'=>'offsite_conversion.fb_pixel_purchase']],'connected_ad_account_id' => $a->id, 'provider' => $a->provider, 'date' => $date, 'spend' => $spend, 'impressions' => 100, 'clicks' => 5, 'conversions' => 1, 'conversion_value' => $val, 'currency' => $cur]);
    }


    private function link(User $u, Client $c): string
    {
        return $this->actingAs($u, 'sanctum')->postJson("/api/v1/clients/{$c->id}/portal-link", ['expires_in_days' => 30])->assertStatus(201)->json('data.token');
    }

    public function test_portal_shows_only_that_clients_recorded_numbers_and_no_account_details(): void
    {
        $u = $this->user('pt-owner@example.com', 'Owner');
        $a = Client::create(['user_id' => $u->id, 'name' => 'Acme', 'brand_color' => '#112233']);
        $b = Client::create(['user_id' => $u->id, 'name' => 'Beta']);
        $meta = $this->acct($u, 'meta', 'pt_m1', $a->id);
        $this->acct($u, 'google', 'pt_g1', $b->id);
        $this->row($meta, Carbon::now()->subDays(2)->format('Y-m-d'), 10, 40);

        $token = $this->link($u, $a);
        $this->app['auth']->forgetGuards();
        $res = $this->getJson("/api/v1/portal/$token")->assertOk();
        $this->assertSame('Acme', $res->json('data.client.name'));
        $platforms = collect($res->json('data.platforms'))->keyBy('provider');
        $this->assertSame('data_available', $platforms['meta']['status']);
        $this->assertSame(10.0, (float) $platforms['meta']['totals_by_currency']['USD']['spend']);
        $this->assertFalse($platforms->has('google'), 'another client\'s platform must not appear');
        $this->assertFalse($platforms->has('tiktok'), 'not connected platforms are left out');
        $body = $res->getContent();
        $this->assertStringNotContainsString('Secret name', $body);
        $this->assertStringNotContainsString('pt_m1', $body);
        $this->assertNull(\App\Models\Scopes\ClientWorkspaceScope::current());
        $this->assertNotNull(ClientPortalLink::first()->last_used_at);
    }

    public function test_bad_expired_and_revoked_links_are_all_404_and_new_link_replaces_old(): void
    {
        $u = $this->user('pt-o2@example.com', 'Owner');
        $c = Client::create(['user_id' => $u->id, 'name' => 'Gamma']);
        $this->getJson('/api/v1/portal/'.str_repeat('a', 48))->assertStatus(404);
        $this->getJson('/api/v1/portal/short')->assertStatus(404);

        $old = $this->link($u, $c);
        $new = $this->link($u, $c);
        $this->app['auth']->forgetGuards();
        $this->getJson("/api/v1/portal/$old")->assertStatus(404);
        $this->getJson("/api/v1/portal/$new")->assertOk();

        ClientPortalLink::where('token_hash', ClientPortalLink::hash($new))->update(['expires_at' => now()->subMinute()]);
        $this->getJson("/api/v1/portal/$new")->assertStatus(404);

        $fresh = $this->link($u, $c);
        $this->actingAs($u, 'sanctum')->deleteJson("/api/v1/clients/{$c->id}/portal-link")->assertOk();
        $this->app['auth']->forgetGuards();
        $this->getJson("/api/v1/portal/$fresh")->assertStatus(404);
        $this->assertDatabaseMissing('client_portal_links', ['token_hash' => $fresh, 'revoked_at' => null]);
    }

    public function test_only_permitted_owner_can_create_links_and_token_is_stored_hashed(): void
    {
        $u = $this->user('pt-o3@example.com', 'Owner');
        $viewer = $this->user('pt-v@example.com', 'Viewer');
        $other = $this->user('pt-o4@example.com', 'Owner');
        $c = Client::create(['user_id' => $u->id, 'name' => 'Delta']);

        $this->actingAs($viewer, 'sanctum')->postJson("/api/v1/clients/{$c->id}/portal-link")->assertStatus(403);
        $this->actingAs($other, 'sanctum')->postJson("/api/v1/clients/{$c->id}/portal-link")->assertStatus(404);
        $token = $this->link($u, $c);
        $this->assertDatabaseMissing('client_portal_links', ['token_hash' => $token]);
        $this->assertDatabaseHas('client_portal_links', ['token_hash' => hash('sha256', $token)]);
        $this->actingAs($u, 'sanctum')->postJson("/api/v1/clients/{$c->id}/portal-link", ['expires_in_days' => 999])->assertStatus(422);
    }
}
