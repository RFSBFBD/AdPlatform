<?php

namespace Tests\Feature;

use App\Models\ProviderDeveloperConfig;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * A platform owner pastes App ID and Secret into the app. They must be encrypted at rest, never come
 * back through the API, and stay per provider so one platform's keys cannot touch another's.
 */
class ProviderSecretStorageTest extends TestCase
{
    use DatabaseTransactions;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder)->run();
        $this->admin = User::factory()->create(['email' => 'owner@qarrarat.test']);
        $this->admin->assignRole('Owner');
        config([
            'platform.admin_emails' => ['owner@qarrarat.test'],
            'advertising.enabled_providers' => ['meta', 'tiktok'],
        ]);
    }

    public function test_the_secret_is_encrypted_in_the_database_and_never_returned(): void
    {
        $secret = 'meta-app-secret-9f2b';

        $res = $this->actingAs($this->admin, 'sanctum')
            ->putJson('/api/v1/admin/developer-configs/meta', [
                'app_id' => '1234567890',
                'app_secret' => $secret,
            ])
            ->assertOk();

        // 1) Stored as ciphertext, not the value that was typed.
        $raw = DB::table('provider_developer_configs')->where('provider', 'meta')->value('app_secret');
        $this->assertNotSame($secret, $raw);
        $this->assertStringNotContainsString($secret, (string) $raw);

        // 2) The model still reads it back for the server-side token exchange.
        $this->assertSame($secret, ProviderDeveloperConfig::where('provider', 'meta')->first()->app_secret);

        // 3) No response carries it, only a masked hint.
        $this->assertStringNotContainsString($secret, $res->getContent());
        $this->assertTrue($res->json('data.has_secret'));

        $list = $this->actingAs($this->admin, 'sanctum')->getJson('/api/v1/admin/developer-configs')->assertOk();
        $this->assertStringNotContainsString($secret, $list->getContent());
        $this->assertStringNotContainsString('meta-app-secret', $list->getContent());
    }

    public function test_each_platform_keeps_its_own_keys(): void
    {
        $this->actingAs($this->admin, 'sanctum')
            ->putJson('/api/v1/admin/developer-configs/meta', ['app_id' => 'meta-id', 'app_secret' => 'meta-secret-value'])
            ->assertOk();
        $this->actingAs($this->admin, 'sanctum')
            ->putJson('/api/v1/admin/developer-configs/tiktok', ['app_id' => 'tiktok-id', 'app_secret' => 'tiktok-secret-value'])
            ->assertOk();

        $this->assertSame('meta-secret-value', ProviderDeveloperConfig::where('provider', 'meta')->first()->app_secret);
        $this->assertSame('tiktok-secret-value', ProviderDeveloperConfig::where('provider', 'tiktok')->first()->app_secret);
        $this->assertSame('meta-id', ProviderDeveloperConfig::where('provider', 'meta')->first()->app_id);
    }

    public function test_a_masked_value_sent_back_does_not_overwrite_the_stored_secret(): void
    {
        $this->actingAs($this->admin, 'sanctum')
            ->putJson('/api/v1/admin/developer-configs/meta', ['app_id' => 'id-1', 'app_secret' => 'the-real-secret'])
            ->assertOk();

        $masked = $this->actingAs($this->admin, 'sanctum')
            ->getJson('/api/v1/admin/developer-configs')->json('data.0.masked_secret');

        $this->actingAs($this->admin, 'sanctum')
            ->putJson('/api/v1/admin/developer-configs/meta', ['app_id' => 'id-1', 'app_secret' => $masked])
            ->assertOk();

        $this->assertSame('the-real-secret', ProviderDeveloperConfig::where('provider', 'meta')->first()->app_secret);
    }

    public function test_only_a_platform_admin_can_write_them(): void
    {
        $agency = User::factory()->create();
        $agency->assignRole('Owner');

        // The admin routes are hidden from a non-admin, so the answer is 403 or 404; what matters is
        // that nothing was written.
        $status = $this->actingAs($agency, 'sanctum')
            ->putJson('/api/v1/admin/developer-configs/meta', ['app_id' => 'x', 'app_secret' => 'y'])
            ->status();
        $this->assertContains($status, [403, 404]);

        $meta = ProviderDeveloperConfig::where('provider', 'meta')->first();
        $this->assertNull($meta?->app_id);
        $this->assertNull($meta?->app_secret);
    }

    public function test_a_provider_error_echoing_the_secret_is_stripped_before_it_is_thrown(): void
    {
        ProviderDeveloperConfig::updateOrCreate(
            ['provider' => 'meta'],
            ['app_id' => 'app-1', 'app_secret' => 'super-secret-value', 'is_enabled' => true],
        );
        // A provider that echoes the request back must not put the secret in the exception message,
        // which is what reaches the log.
        \Illuminate\Support\Facades\Http::fake([
            'graph.facebook.com/*' => \Illuminate\Support\Facades\Http::response(
                'bad request: client_secret=super-secret-value', 400
            ),
        ]);

        try {
            (new \App\Services\Advertising\Adapters\MetaAdsAdapter())->handleOAuthCallback('code', 'https://api.test/cb');
            $this->fail('expected the exchange to fail');
        } catch (\RuntimeException $e) {
            $this->assertStringNotContainsString('super-secret-value', $e->getMessage());
            $this->assertStringContainsString('••••••••', $e->getMessage());
        }
    }
}
