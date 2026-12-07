<?php

namespace Tests\Feature;

use App\Models\AgencySubscription;
use App\Models\Client;
use App\Models\ConnectedAdAccount;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class TeamSeatsTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
    }

    private function agency(string $email, string $plan = 'agency'): User
    {
        $u = User::create(['name' => 'Agency '.$email, 'email' => $email, 'password' => 'password123', 'status' => 'active']);
        $u->assignRole('Agency');
        AgencySubscription::create(['user_id' => $u->id, 'plan' => $plan, 'status' => 'active', 'current_period_end' => now()->addMonth()]);

        return $u;
    }

    private function acct(User $u, string $p, string $ext, ?int $client): ConnectedAdAccount
    {
        return ConnectedAdAccount::create(['user_id' => $u->id, 'provider' => $p, 'external_account_id' => $ext, 'account_name' => "$p $ext", 'currency' => 'USD', 'timezone' => 'UTC', 'access_token' => 't', 'status' => 'active', 'client_id' => $client]);
    }

    private function join(User $owner, array $body, string $email): User
    {
        $r = $this->actingAs($owner, 'sanctum')->postJson('/api/v1/team/invitations', $body + ['email' => $email])->assertStatus(201);
        $this->postJson('/api/v1/team/invitations/'.$r->json('data.token').'/accept', ['name' => 'Member', 'password' => 'Member-Passw0rd!'])->assertStatus(201);

        return User::where('email', $email)->firstOrFail();
    }

    public function test_invite_accept_login_and_member_works_inside_the_agency(): void
    {
        $owner = $this->agency('ts-owner@example.com');
        $c = Client::create(['user_id' => $owner->id, 'name' => 'Acme']);
        $this->acct($owner, 'meta', 'ts_m1', $c->id);

        $inv = $this->actingAs($owner, 'sanctum')->postJson('/api/v1/team/invitations', ['email' => 'ts-m@example.com', 'role' => 'Analyst'])->assertStatus(201);
        $token = $inv->json('data.token');
        $this->assertDatabaseMissing('team_invitations', ['token_hash' => $token]); // only the hash is stored
        $this->getJson("/api/v1/team/invitations/$token")->assertOk()->assertJsonPath('data.role', 'Analyst');
        $this->postJson("/api/v1/team/invitations/$token/accept", ['name' => 'Sara', 'password' => 'short'])->assertStatus(422);
        $this->postJson("/api/v1/team/invitations/$token/accept", ['name' => 'Sara', 'password' => 'Member-Passw0rd!'])->assertStatus(201);
        $this->postJson("/api/v1/team/invitations/$token/accept", ['name' => 'Sara', 'password' => 'Member-Passw0rd!'])->assertStatus(404); // single use

        $login = $this->postJson('/api/v1/auth/login', ['email' => 'ts-m@example.com', 'password' => 'Member-Passw0rd!'])->assertOk();
        $this->assertSame(['Analyst'], $login->json('data.user.roles'));

        $m = User::where('email', 'ts-m@example.com')->first();
        $this->assertSame($owner->id, $m->agency_owner_id);
        $this->actingAs($m, 'sanctum')->getJson('/api/v1/clients')->assertOk()->assertJsonPath('data.clients.0.name', 'Acme');
        $this->actingAs($m, 'sanctum')->getJson('/api/v1/ad-accounts')->assertOk()->assertJsonCount(1, 'data');
        $u = $this->actingAs($m, 'sanctum')->getJson('/api/v1/billing/usage')->assertOk();
        $this->assertSame('agency', $u->json('data.plan'));
        $this->assertFalse($u->json('data.unlimited_owner'));
        $this->assertSame(2, $u->json('data.seats.used'));
        $this->actingAs($m, 'sanctum')->getJson('/api/v1/auth/me')->assertJsonPath('data.is_team_member', true);
    }

    public function test_member_cannot_manage_the_team_or_workspaces_and_viewer_cannot_manage_accounts(): void
    {
        $owner = $this->agency('ts-o2@example.com');
        $mgr = $this->join($owner, ['role' => 'Agency'], 'ts-mgr@example.com');
        $this->actingAs($mgr, 'sanctum')->getJson('/api/v1/team')->assertStatus(403)->assertJsonPath('error.code', 'OWNER_ONLY');
        $this->actingAs($mgr, 'sanctum')->postJson('/api/v1/team/invitations', ['email' => 'x@example.com', 'role' => 'Viewer'])->assertStatus(403);
        $this->actingAs($mgr, 'sanctum')->postJson('/api/v1/clients', ['name' => 'New'])->assertStatus(403)->assertJsonPath('error.code', 'OWNER_ONLY');
        $viewer = $this->join($owner, ['role' => 'Viewer'], 'ts-v@example.com');
        $this->actingAs($viewer, 'sanctum')->getJson('/api/v1/team')->assertStatus(403);
        $this->actingAs($viewer, 'sanctum')->postJson('/api/v1/clients', ['name' => 'New'])->assertStatus(403);
    }

    public function test_platform_roles_cannot_be_given_to_members(): void
    {
        $owner = $this->agency('ts-o3@example.com');
        foreach (['Owner', 'Admin'] as $role) {
            $this->actingAs($owner, 'sanctum')->postJson('/api/v1/team/invitations', ['email' => "ts-$role@example.com", 'role' => $role])->assertStatus(422);
        }
    }

    public function test_seat_limit_counts_members_and_pending_invitations(): void
    {
        $owner = $this->agency('ts-o4@example.com', 'starter'); // 2 seats: owner + 1
        $this->actingAs($owner, 'sanctum')->postJson('/api/v1/team/invitations', ['email' => 'ts-a@example.com', 'role' => 'Viewer'])->assertStatus(201);
        $this->actingAs($owner, 'sanctum')->postJson('/api/v1/team/invitations', ['email' => 'ts-b@example.com', 'role' => 'Viewer'])->assertStatus(422)->assertJsonPath('error.code', 'PLAN_LIMIT_SEATS');
        $list = $this->actingAs($owner, 'sanctum')->getJson('/api/v1/team')->assertOk();
        $this->assertSame(2, $list->json('data.seats.used'));
        $this->actingAs($owner, 'sanctum')->deleteJson('/api/v1/team/invitations/'.$list->json('data.invitations.0.id'))->assertOk();
        $this->actingAs($owner, 'sanctum')->postJson('/api/v1/team/invitations', ['email' => 'ts-b@example.com', 'role' => 'Viewer'])->assertStatus(201);
    }

    public function test_restricted_member_sees_only_the_allowed_client(): void
    {
        $owner = $this->agency('ts-o5@example.com');
        $a = Client::create(['user_id' => $owner->id, 'name' => 'Allowed']);
        $b = Client::create(['user_id' => $owner->id, 'name' => 'Hidden']);
        $this->acct($owner, 'meta', 'ts_a', $a->id);
        $this->acct($owner, 'google', 'ts_b', $b->id);
        $this->acct($owner, 'tiktok', 'ts_n', null);
        $m = $this->join($owner, ['role' => 'Agency', 'client_ids' => [$a->id]], 'ts-r@example.com');

        $names = fn ($r) => collect($r->json('data.clients'))->pluck('name')->all();
        $this->assertSame(['Allowed'], $names($this->actingAs($m, 'sanctum')->getJson('/api/v1/clients')->assertOk()));
        $this->actingAs($m, 'sanctum')->getJson('/api/v1/ad-accounts')->assertOk()->assertJsonCount(1, 'data');
        $this->actingAs($m, 'sanctum')->withHeaders(['X-Client-Id' => (string) $b->id])->getJson('/api/v1/ad-accounts')->assertStatus(404);
        $this->actingAs($m, 'sanctum')->withHeaders(['X-Client-Id' => 'all'])->getJson('/api/v1/ad-accounts')->assertOk()->assertJsonCount(1, 'data');
        $this->actingAs($m, 'sanctum')->withHeaders(['X-Client-Id' => (string) $a->id])->getJson('/api/v1/ad-accounts')->assertOk()->assertJsonCount(1, 'data');
        $this->actingAs($m, 'sanctum')->putJson("/api/v1/clients/{$b->id}", ['name' => 'Hacked'])->assertStatus(404);
        $this->app['auth']->forgetGuards();
        $this->defaultHeaders = []; // withHeaders sticks to later requests in a test
        $this->actingAs($owner, 'sanctum')->getJson('/api/v1/ad-accounts')->assertOk()->assertJsonCount(3, 'data');
    }

    public function test_another_agency_cannot_touch_the_team_and_removed_or_suspended_members_lose_access(): void
    {
        $owner = $this->agency('ts-o6@example.com');
        $other = $this->agency('ts-other@example.com');
        $m = $this->join($owner, ['role' => 'Viewer'], 'ts-gone@example.com');
        $this->actingAs($other, 'sanctum')->putJson("/api/v1/team/members/{$m->id}", ['role' => 'Agency'])->assertStatus(404);
        $this->actingAs($other, 'sanctum')->deleteJson("/api/v1/team/members/{$m->id}")->assertStatus(404);
        $this->assertCount(0, $this->actingAs($other, 'sanctum')->getJson('/api/v1/team')->json('data.members'));

        $this->actingAs($owner, 'sanctum')->putJson("/api/v1/team/members/{$m->id}", ['role' => 'Analyst'])->assertOk()->assertJsonPath('data.role', 'Analyst');
        $owner->update(['status' => 'suspended']);
        $this->actingAs($m->fresh(), 'sanctum')->getJson('/api/v1/auth/me')->assertStatus(403);
        $this->postJson('/api/v1/auth/login', ['email' => 'ts-gone@example.com', 'password' => 'Member-Passw0rd!'])->assertStatus(403);
        $owner->update(['status' => 'active']);
        $this->actingAs($owner, 'sanctum')->deleteJson("/api/v1/team/members/{$m->id}")->assertOk();
        $this->postJson('/api/v1/auth/login', ['email' => 'ts-gone@example.com', 'password' => 'Member-Passw0rd!'])->assertStatus(401);
    }

    public function test_expired_and_revoked_invitations_are_refused(): void
    {
        $owner = $this->agency('ts-o7@example.com');
        $r = $this->actingAs($owner, 'sanctum')->postJson('/api/v1/team/invitations', ['email' => 'ts-e@example.com', 'role' => 'Viewer'])->assertStatus(201);
        \App\Models\TeamInvitation::query()->update(['expires_at' => now()->subMinute()]);
        $this->postJson('/api/v1/team/invitations/'.$r->json('data.token').'/accept', ['name' => 'X', 'password' => 'Member-Passw0rd!'])->assertStatus(404);
        $this->getJson('/api/v1/team/invitations/not-a-real-token')->assertStatus(404);
    }
}
