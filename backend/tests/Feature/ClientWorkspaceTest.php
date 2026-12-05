<?php

namespace Tests\Feature;

use App\Models\AgencySubscription;
use App\Models\Client;
use App\Models\ConnectedAdAccount;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class ClientWorkspaceTest extends TestCase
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

    private function acct(User $u, string $p, string $ext): ConnectedAdAccount
    {
        return ConnectedAdAccount::create(['user_id' => $u->id, 'provider' => $p, 'external_account_id' => $ext, 'account_name' => "$p $ext", 'currency' => 'USD', 'timezone' => 'UTC', 'access_token' => 't', 'status' => 'active']);
    }

    public function test_create_assign_and_scope_every_account_query_to_the_selected_client(): void
    {
        $u = $this->user('cw-owner@example.com', 'Owner');
        // Workspaces are a paid-plan allowance; an account without a subscription row
        // sits on the lowest limits and could not create the second workspace.
        AgencySubscription::create(['user_id' => $u->id, 'plan' => 'agency', 'status' => 'active']);
        $meta = $this->acct($u, 'meta', 'cw_m1');
        $google = $this->acct($u, 'google', 'cw_g1');

        $a = $this->actingAs($u, 'sanctum')->postJson('/api/v1/clients', ['name' => 'Acme', 'currency' => 'egp', 'brand_color' => '#112233'])->assertStatus(201);
        $this->assertSame('EGP', $a->json('data.currency'));
        $b = $this->actingAs($u, 'sanctum')->postJson('/api/v1/clients', ['name' => 'Beta'])->assertStatus(201);
        $aid = $a->json('data.id');
        $bid = $b->json('data.id');

        $this->actingAs($u, 'sanctum')->postJson("/api/v1/clients/$aid/accounts", ['account_ids' => [$meta->id]])->assertOk()->assertJsonPath('data.account_count', 1);
        $this->actingAs($u, 'sanctum')->postJson("/api/v1/clients/$bid/accounts", ['account_ids' => [$google->id]])->assertOk();

        $index = $this->actingAs($u, 'sanctum')->getJson('/api/v1/clients')->assertOk();
        $this->assertSame(0, $index->json('data.unassigned_accounts'));

        // Account list: all, then each client
        $all = $this->actingAs($u, 'sanctum')->getJson('/api/v1/ad-accounts')->assertOk();
        $this->assertCount(2, $all->json('data'));
        $onlyA = $this->actingAs($u, 'sanctum')->withHeader('X-Client-Id', (string) $aid)->getJson('/api/v1/ad-accounts')->assertOk();
        $this->flushHeaders();
        $this->assertSame([$meta->id], array_column($onlyA->json('data'), 'id'));
        $this->assertSame($aid, $onlyA->json('data.0.client_id'));

        // Data coverage (feeds the dashboard) follows the same scope
        $cov = $this->actingAs($u, 'sanctum')->withHeader('X-Client-Id', (string) $bid)->getJson('/api/v1/analytics/data-coverage')->assertOk();
        $this->flushHeaders();
        $p = collect($cov->json('data.platforms'))->keyBy('provider');
        $this->assertSame('not_connected', $p['meta']['status']);
        $this->assertSame('connected_no_data', $p['google']['status']);

        // The scope never leaks into the next request
        $again = $this->actingAs($u, 'sanctum')->getJson('/api/v1/ad-accounts')->assertOk();
        $this->assertCount(2, $again->json('data'));
        $this->assertNull(\App\Models\Scopes\ClientWorkspaceScope::current());
    }

    public function test_another_users_client_is_not_found_and_cannot_receive_my_accounts(): void
    {
        $u = $this->user('cw-a@example.com', 'Owner');
        $other = $this->user('cw-b@example.com', 'Owner');
        $theirs = Client::create(['user_id' => $other->id, 'name' => 'Theirs']);
        $mine = $this->acct($u, 'meta', 'cw_m2');
        $theirAcct = $this->acct($other, 'meta', 'cw_m3');

        $this->actingAs($u, 'sanctum')->withHeader('X-Client-Id', (string) $theirs->id)->getJson('/api/v1/ad-accounts')->assertStatus(404);
        $this->flushHeaders();
        $this->actingAs($u, 'sanctum')->postJson("/api/v1/clients/{$theirs->id}/accounts", ['account_ids' => [$mine->id]])->assertStatus(404);
        $own = Client::create(['user_id' => $u->id, 'name' => 'Own']);
        $this->actingAs($u, 'sanctum')->postJson("/api/v1/clients/{$own->id}/accounts", ['account_ids' => [$theirAcct->id]])->assertStatus(404);
        $this->assertNull(ConnectedAdAccount::withoutGlobalScopes()->find($theirAcct->id)->client_id);
        $this->actingAs($u, 'sanctum')->withHeader('X-Client-Id', 'abc')->getJson('/api/v1/ad-accounts')->assertStatus(404);
        $this->flushHeaders();
    }

    public function test_viewer_cannot_change_clients_and_delete_unassigns_without_deleting_accounts(): void
    {
        $viewer = $this->user('cw-v@example.com', 'Viewer');
        $this->actingAs($viewer, 'sanctum')->postJson('/api/v1/clients', ['name' => 'Nope'])->assertStatus(403);
        $this->actingAs($viewer, 'sanctum')->getJson('/api/v1/clients')->assertOk();

        $u = $this->user('cw-o2@example.com', 'Owner');
        $acct = $this->acct($u, 'tiktok', 'cw_t1');
        $c = Client::create(['user_id' => $u->id, 'name' => 'Gone']);
        $acct->forceFill(['client_id' => $c->id])->save();
        $this->actingAs($u, 'sanctum')->deleteJson("/api/v1/clients/{$c->id}")->assertOk();
        $fresh = ConnectedAdAccount::withoutGlobalScopes()->find($acct->id);
        $this->assertNotNull($fresh);
        $this->assertNull($fresh->client_id);
    }

    public function test_client_names_are_unique_per_user_and_validated(): void
    {
        $u = $this->user('cw-o3@example.com', 'Owner');
        $this->actingAs($u, 'sanctum')->postJson('/api/v1/clients', ['name' => 'Dup'])->assertStatus(201);
        $this->actingAs($u, 'sanctum')->postJson('/api/v1/clients', ['name' => 'Dup'])->assertStatus(422);
        $this->actingAs($u, 'sanctum')->postJson('/api/v1/clients', ['name' => 'X', 'brand_color' => 'red'])->assertStatus(422);
        $this->actingAs($u, 'sanctum')->postJson('/api/v1/clients', ['name' => 'Y', 'logo_url' => 'http://insecure.example/x.png'])->assertStatus(422);
    }
}
