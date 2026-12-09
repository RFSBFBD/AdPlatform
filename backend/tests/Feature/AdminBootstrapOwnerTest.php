<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

/**
 * The shipped .env leaves ADMIN_BOOTSTRAP_EMAIL and PLATFORM_ADMIN_EMAILS blank. That used to create an
 * owner with an empty address and an empty admin list, so nobody could reach the owner panel at all.
 */
class AdminBootstrapOwnerTest extends TestCase
{
    use DatabaseTransactions;

    public function test_a_blank_environment_still_produces_one_reachable_platform_owner(): void
    {
        $this->seed(RoleAndPermissionSeeder::class);

        $this->assertNotEmpty(config('platform.admin_emails'));
        $this->assertNotContains('', config('platform.admin_emails'));
        $this->assertFalse(User::where('email', '')->exists(), 'No account may exist without an address.');

        $owner = User::where('email', config('platform.admin_emails')[0])->first();

        $this->assertNotNull($owner, 'The bootstrap owner was not created on the address the panel expects.');
        $this->assertTrue($owner->isPlatformAdmin());
    }

    public function test_that_owner_can_actually_open_the_owner_panel(): void
    {
        $this->seed(RoleAndPermissionSeeder::class);
        $owner = User::where('email', config('platform.admin_emails')[0])->firstOrFail();

        $this->actingAs($owner, 'sanctum')->getJson('/api/v1/platform/plans')->assertOk();
        $this->actingAs($owner, 'sanctum')->getJson('/api/v1/platform/agencies')->assertOk();
    }
}
