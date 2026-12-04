<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class ApprovalFlowTest extends TestCase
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

    private function portalToken(User $owner, Client $c): string
    {
        return $this->as($owner)->postJson("/api/v1/clients/{$c->id}/portal-link", [])->assertStatus(201)->json('data.token');
    }

    public function test_full_two_step_flow_is_logged_and_client_can_approve(): void
    {
        $owner = $this->user('ap-owner@example.test', 'Agency');
        $analyst = $this->user('ap-analyst@example.test', 'Analyst', $owner);
        $c = Client::create(['user_id' => $owner->id, 'name' => 'Acme']);
        $token = $this->portalToken($owner, $c);

        $id = $this->as($analyst)->postJson('/api/v1/approvals', ['client_id' => $c->id, 'title' => 'Ramadan post', 'body' => 'Copy'])->assertStatus(201)->json('data.id');
        // client sees nothing yet
        $this->getJson("/api/v1/portal/$token/approvals")->assertOk()->assertJsonCount(0, 'data');
        // an analyst cannot approve internally, and cannot skip the submit step
        $this->as($analyst)->postJson("/api/v1/approvals/$id/internal-approve")->assertStatus(403);
        $this->as($owner)->postJson("/api/v1/approvals/$id/internal-approve")->assertStatus(422);
        $this->as($analyst)->postJson("/api/v1/approvals/$id/submit")->assertOk()->assertJsonPath('data.status', 'pending_internal');
        $this->getJson("/api/v1/portal/$token/approvals")->assertJsonCount(0, 'data');
        $this->as($owner)->postJson("/api/v1/approvals/$id/internal-approve")->assertOk()->assertJsonPath('data.status', 'pending_client');
        $this->getJson("/api/v1/portal/$token/approvals")->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'Ramadan post');
        $this->postJson("/api/v1/portal/$token/approvals/$id/approve")->assertOk();
        $res = $this->as($owner)->getJson('/api/v1/approvals')->assertOk();
        $this->assertSame('approved', $res->json('data.0.status'));
        $actions = array_column($res->json('data.0.events'), 'action');
        $this->assertSame(['created', 'submitted', 'internal_approved', 'client_approved'], $actions);
        $this->assertSame('Acme', $res->json('data.0.events.3.actor'));
        // cannot answer twice
        $this->postJson("/api/v1/portal/$token/approvals/$id/approve")->assertStatus(422);
    }

    public function test_rejections_return_to_draft_with_note(): void
    {
        $owner = $this->user('ap-owner2@example.test', 'Agency');
        $c = Client::create(['user_id' => $owner->id, 'name' => 'Beta']);
        $token = $this->portalToken($owner, $c);
        $id = $this->as($owner)->postJson('/api/v1/approvals', ['client_id' => $c->id, 'title' => 'Ad A'])->json('data.id');
        $this->as($owner)->postJson("/api/v1/approvals/$id/submit")->assertOk();
        $this->as($owner)->postJson("/api/v1/approvals/$id/internal-reject", [])->assertStatus(422);
        $this->as($owner)->postJson("/api/v1/approvals/$id/internal-reject", ['note' => 'fix the headline'])->assertOk()->assertJsonPath('data.status', 'draft');
        $this->as($owner)->putJson("/api/v1/approvals/$id", ['title' => 'Ad A v2'])->assertOk();
        $this->as($owner)->postJson("/api/v1/approvals/$id/submit")->assertOk();
        $this->as($owner)->postJson("/api/v1/approvals/$id/internal-approve")->assertOk();
        $this->postJson("/api/v1/portal/$token/approvals/$id/request-changes", [])->assertStatus(422);
        $this->postJson("/api/v1/portal/$token/approvals/$id/request-changes", ['note' => 'logo smaller'])->assertOk();
        $row = $this->as($owner)->getJson('/api/v1/approvals')->json('data.0');
        $this->assertSame('draft', $row['status']);
        $this->assertSame('logo smaller', $row['last_note']);
        $this->assertContains('client_changes_requested', array_column($row['events'], 'action'));
    }

    public function test_isolation_between_agencies_clients_and_viewers(): void
    {
        $o1 = $this->user('ap-o1@example.test', 'Agency');
        $o2 = $this->user('ap-o2@example.test', 'Agency');
        $c1 = Client::create(['user_id' => $o1->id, 'name' => 'C1']);
        $c1b = Client::create(['user_id' => $o1->id, 'name' => 'C1b']);
        $c2 = Client::create(['user_id' => $o2->id, 'name' => 'C2']);
        $t1 = $this->portalToken($o1, $c1);
        $viewer = $this->user('ap-viewer@example.test', 'Viewer', $o1);
        $restricted = $this->user('ap-restricted@example.test', 'Analyst', $o1);
        \DB::table('client_user')->insert(['user_id' => $restricted->id, 'client_id' => $c1->id]);

        $this->as($o1)->postJson('/api/v1/approvals', ['client_id' => $c2->id, 'title' => 'x'])->assertStatus(404);
        $this->as($viewer)->postJson('/api/v1/approvals', ['client_id' => $c1->id, 'title' => 'x'])->assertStatus(403);
        $this->as($restricted)->postJson('/api/v1/approvals', ['client_id' => $c1b->id, 'title' => 'x'])->assertStatus(404);
        $id = $this->as($restricted)->postJson('/api/v1/approvals', ['client_id' => $c1->id, 'title' => 'ok'])->assertStatus(201)->json('data.id');
        $this->as($viewer)->getJson('/api/v1/approvals')->assertOk()->assertJsonCount(1, 'data');
        $this->as($o2)->postJson("/api/v1/approvals/$id/submit")->assertStatus(404);
        // another client's portal link cannot touch it
        $t2 = $this->portalToken($o2, $c2);
        $this->as($o1)->postJson("/api/v1/approvals/$id/submit")->assertOk();
        $this->as($o1)->postJson("/api/v1/approvals/$id/internal-approve")->assertOk();
        $this->postJson("/api/v1/portal/$t2/approvals/$id/approve")->assertStatus(404);
        $this->postJson('/api/v1/portal/'.str_repeat('a', 48)."/approvals/$id/approve")->assertStatus(404);
        $this->postJson("/api/v1/portal/$t1/approvals/$id/approve")->assertOk();
    }

    public function test_restricted_member_cannot_make_report_link_for_other_client(): void
    {
        $o = $this->user('ap-o3@example.test', 'Agency');
        $c = Client::create(['user_id' => $o->id, 'name' => 'A']);
        $other = Client::create(['user_id' => $o->id, 'name' => 'B']);
        $m = $this->user('ap-m3@example.test', 'Agency', $o);
        \DB::table('client_user')->insert(['user_id' => $m->id, 'client_id' => $c->id]);
        $this->as($m)->postJson("/api/v1/clients/{$other->id}/portal-link", [])->assertStatus(404);
        $this->as($m)->postJson("/api/v1/clients/{$c->id}/portal-link", [])->assertStatus(201);
    }

    public function test_connect_link_lifecycle(): void
    {
        $o = $this->user('ap-o4@example.test', 'Agency');
        $c = Client::create(['user_id' => $o->id, 'name' => 'Gamma']);
        $viewer = $this->user('ap-v4@example.test', 'Viewer', $o);
        $this->as($viewer)->postJson("/api/v1/clients/{$c->id}/connect-link")->assertStatus(403);
        $tok = $this->as($o)->postJson("/api/v1/clients/{$c->id}/connect-link", [])->assertStatus(201)->json('data.token');
        $this->as($o)->getJson("/api/v1/clients/{$c->id}/connect-link")->assertJsonPath('data.opened_at', null);
        $this->getJson("/api/v1/connect/$tok")->assertOk()->assertJsonPath('data.client', 'Gamma')->assertJsonPath('data.connect_available', false);
        $this->as($o)->getJson("/api/v1/clients/{$c->id}/connect-link")->assertJsonPath('data.expired', false);
        $this->assertNotNull($this->as($o)->getJson("/api/v1/clients/{$c->id}/connect-link")->json('data.opened_at'));
        // a new link replaces the old
        $new = $this->as($o)->postJson("/api/v1/clients/{$c->id}/connect-link", [])->json('data.token');
        $this->getJson("/api/v1/connect/$tok")->assertStatus(404);
        $this->getJson("/api/v1/connect/$new")->assertOk();
        // expiry
        \DB::table('client_connect_links')->where('client_id', $c->id)->update(['expires_at' => now()->subMinute()]);
        $this->getJson("/api/v1/connect/$new")->assertStatus(410)->assertJsonPath('state', 'expired');
        // revoke
        $again = $this->as($o)->postJson("/api/v1/clients/{$c->id}/connect-link", [])->json('data.token');
        $this->as($o)->deleteJson("/api/v1/clients/{$c->id}/connect-link")->assertOk();
        $this->getJson("/api/v1/connect/$again")->assertStatus(404);
    }

    public function test_login_response_tells_the_app_the_user_is_a_team_member(): void
    {
        $o = $this->user('ap-o5@example.test', 'Agency');
        $this->user('ap-v5@example.test', 'Viewer', $o);
        $this->defaultHeaders = [];
        $this->postJson('/api/v1/auth/login', ['email' => 'ap-v5@example.test', 'password' => 'password123'])->assertOk()->assertJsonPath('data.user.is_team_member', true);
        $this->postJson('/api/v1/auth/login', ['email' => 'ap-o5@example.test', 'password' => 'password123'])->assertOk()->assertJsonPath('data.user.is_team_member', false);
    }
}
