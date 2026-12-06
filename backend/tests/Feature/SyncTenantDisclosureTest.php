<?php

namespace Tests\Feature;

use App\Models\ConnectedAdAccount;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * An ad account that belongs to another agency and an id that does not exist
 * must be indistinguishable. A 403 for the first and a 404 for the second told
 * a caller which ids are live.
 */
class SyncTenantDisclosureTest extends TestCase
{
    use DatabaseTransactions;

    private User $mine;
    private User $other;
    private ConnectedAdAccount $foreign;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();

        $this->mine = User::create(['name' => 'Mine', 'email' => 'mine-sync@example.com', 'password' => 'Password123!', 'status' => 'active']);
        $this->mine->assignRole('Agency');
        $this->other = User::create(['name' => 'Other', 'email' => 'other-sync@example.com', 'password' => 'Password123!', 'status' => 'active']);
        $this->other->assignRole('Agency');

        $this->foreign = ConnectedAdAccount::create([
            'user_id' => $this->other->id,
            'provider' => 'meta',
            'external_account_id' => 'act_foreign_1',
            'account_name' => 'Meta foreign',
            'currency' => 'EGP',
            'timezone' => 'Africa/Cairo',
            'access_token' => 'token',
            'status' => 'connected',
        ]);
    }

    public function test_a_foreign_account_answers_exactly_like_a_missing_one(): void
    {
        Sanctum::actingAs($this->mine);

        foreach (['sync-status', 'sync-history'] as $route) {
            $foreign = $this->getJson("/api/v1/ad-accounts/{$this->foreign->id}/{$route}");
            $missing = $this->getJson('/api/v1/ad-accounts/999999/'.$route);

            $this->assertSame(404, $foreign->status(), "{$route} must not reveal a foreign account");
            $this->assertSame($missing->status(), $foreign->status(), "{$route} must answer the same for both");
            $this->assertSame('NOT_FOUND', $foreign->json('error.code'));
        }
    }

    public function test_triggering_a_sync_on_a_foreign_account_answers_like_a_missing_one(): void
    {
        Sanctum::actingAs($this->mine);

        $foreign = $this->postJson("/api/v1/ad-accounts/{$this->foreign->id}/sync", []);
        $missing = $this->postJson('/api/v1/ad-accounts/999999/sync', []);

        $this->assertSame(404, $foreign->status());
        $this->assertSame($missing->status(), $foreign->status());
        $this->assertSame('NOT_FOUND', $foreign->json('error.code'));
    }

    public function test_the_owner_still_reaches_its_own_account(): void
    {
        Sanctum::actingAs($this->other);

        $this->getJson("/api/v1/ad-accounts/{$this->foreign->id}/sync-status")->assertOk();
        $this->getJson("/api/v1/ad-accounts/{$this->foreign->id}/sync-history")->assertOk();
    }
}
