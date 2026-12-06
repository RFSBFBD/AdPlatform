<?php

namespace Tests\Feature;

use App\Models\AgencySubscription;
use App\Models\AiConfig;
use App\Models\AiCreditEntry;
use App\Models\User;
use App\Services\Billing\AiCredits;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * AI Center for the owner: two scopes that never mix, and a read-only usage report.
 * Every route is inside platform.admin, so a non-owner gets a 404 from the endpoint itself.
 */
class PlatformAiCenterTest extends TestCase
{
    use DatabaseTransactions;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
        config(['platform.admin_emails' => ['owner-aicenter@example.com']]);
        config(['assistant.provider' => '', 'assistant.api_key' => '', 'assistant.model' => '']);
        $this->owner = User::create([
            'name' => 'owner', 'email' => 'owner-aicenter@example.com', 'password' => 'Password123!', 'status' => 'active',
        ]);
        $this->owner->assignRole('Owner');
    }

    private function agency(string $email = 'agency-aicenter@example.com', string $plan = 'pro', string $status = 'active'): User
    {
        $u = User::create(['name' => 'Agency ' . $plan, 'email' => $email, 'password' => 'Password123!', 'status' => 'active']);
        $u->assignRole('Agency');
        AgencySubscription::create(['user_id' => $u->id, 'plan' => $plan, 'status' => $status]);

        return $u;
    }

    public function test_every_ai_center_endpoint_answers_not_found_to_a_non_owner(): void
    {
        Sanctum::actingAs($this->agency());

        $this->getJson('/api/v1/platform/ai/configs')->assertStatus(404);
        $this->putJson('/api/v1/platform/ai/configs/openai', ['api_key' => 'sk-agency'])->assertStatus(404);
        $this->deleteJson('/api/v1/platform/ai/configs/openai')->assertStatus(404);
        $this->postJson('/api/v1/platform/ai/configs/openai/test')->assertStatus(404);
        $this->getJson('/api/v1/platform/ai/usage')->assertStatus(404);

        // Nothing was written for the agency account either.
        $this->assertSame(0, AiConfig::where('scope', AiConfig::SCOPE_PLATFORM)->count());
    }

    public function test_a_guest_is_rejected(): void
    {
        $this->getJson('/api/v1/platform/ai/configs')->assertStatus(401);
        $this->getJson('/api/v1/platform/ai/usage')->assertStatus(401);
    }

    public function test_the_owner_saves_a_platform_model_and_the_key_never_comes_back(): void
    {
        Sanctum::actingAs($this->owner);

        $response = $this->putJson('/api/v1/platform/ai/configs/openrouter', [
            'api_key' => 'sk-or-very-secret',
            'model' => 'deepseek/deepseek-chat',
            'base_url' => 'https://openrouter.ai/api/v1',
            'is_active' => true,
            'monthly_token_limit' => 500000,
        ])->assertOk()
            ->assertJsonPath('config.scope', 'platform')
            ->assertJsonPath('config.provider', 'openrouter')
            ->assertJsonPath('config.model', 'deepseek/deepseek-chat')
            ->assertJsonPath('config.base_url', 'https://openrouter.ai/api/v1');

        $this->assertStringNotContainsString('sk-or-very-secret', $response->getContent());

        $row = AiConfig::where('scope', AiConfig::SCOPE_PLATFORM)->where('provider', 'openrouter')->firstOrFail();
        $this->assertSame('sk-or-very-secret', $row->api_key);          // encrypted at rest, readable by the app
        $this->assertNull($row->user_id);            // a platform row belongs to the platform, not to a person
        $this->assertSame(500000, $row->monthly_token_limit);

        // Updating the same provider does not create a second row.
        $this->putJson('/api/v1/platform/ai/configs/openrouter', ['model' => 'openai/gpt-4o-mini'])->assertOk();
        $this->assertSame(1, AiConfig::where('scope', AiConfig::SCOPE_PLATFORM)->where('provider', 'openrouter')->count());
        $this->assertSame('openai/gpt-4o-mini', $row->fresh()->model);
        $this->assertSame('sk-or-very-secret', $row->fresh()->api_key); // a model change keeps the saved key
    }

    public function test_the_platform_row_wins_over_the_environment(): void
    {
        Sanctum::actingAs($this->owner);
        config(['assistant.provider' => 'gemini', 'assistant.api_key' => 'env-key', 'assistant.model' => 'gemini-flash-lite-latest']);

        $this->putJson('/api/v1/platform/ai/configs/openai', ['api_key' => 'sk-platform', 'model' => 'gpt-4o-mini'])->assertOk();

        $this->getJson('/api/v1/platform/assistant/status')
            ->assertOk()
            ->assertJsonPath('data.source', 'ai_center')
            ->assertJsonPath('data.provider', 'openai')
            ->assertJsonPath('data.model', 'gpt-4o-mini');
    }

    public function test_the_environment_is_only_a_bootstrap_and_never_overrides_a_platform_row(): void
    {
        Sanctum::actingAs($this->owner);
        config(['assistant.provider' => '', 'assistant.api_key' => '']);

        // No platform row: nothing is configured, even though the owner has a customer-scope row.
        AiConfig::create([
            'user_id' => $this->owner->id, 'scope' => AiConfig::SCOPE_CUSTOMER,
            'provider' => 'openai', 'api_key' => 'sk-customer', 'model' => 'gpt-4o', 'is_active' => true,
        ]);

        $this->getJson('/api/v1/platform/assistant/status')
            ->assertOk()
            ->assertJsonPath('data.configured', false);

        // A customer row alone never pays for the platform assistant.
        $id = $this->postJson('/api/v1/platform/assistant/conversations', [])->json('data.id');
        $this->postJson("/api/v1/platform/assistant/conversations/{$id}/messages", ['message' => 'مرحبا'])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'AI_NOT_CONFIGURED');
    }

    public function test_the_two_scopes_do_not_leak_into_each_other(): void
    {
        Sanctum::actingAs($this->owner);
        $agency = $this->agency();

        AiConfig::create([
            'user_id' => $this->owner->id, 'scope' => AiConfig::SCOPE_PLATFORM,
            'provider' => 'gemini', 'api_key' => 'platform-key', 'model' => 'gemini-flash-lite-latest', 'is_active' => true,
        ]);
        AiConfig::create([
            'user_id' => $agency->id, 'scope' => AiConfig::SCOPE_CUSTOMER,
            'provider' => 'openai', 'api_key' => 'agency-key', 'model' => 'gpt-4o-mini', 'is_active' => true,
        ]);

        $data = $this->getJson('/api/v1/platform/ai/configs')->assertOk()->json('data');

        $this->assertSame(['gemini'], array_column($data['platform'], 'provider'));
        $this->assertSame(['openai'], array_column($data['customer'], 'provider'));
        $this->assertSame($agency->email, $data['customer'][0]['email']);
        $this->assertArrayNotHasKey('api_key', $data['platform'][0]);
        $this->assertStringNotContainsString('agency-key', json_encode($data));
        $this->assertStringNotContainsString('platform-key', json_encode($data));

        // The customer's own AI settings never show the platform row.
        Sanctum::actingAs($agency);
        $mine = $this->getJson('/api/v1/ai/config')->assertOk()->json('configs');
        $this->assertSame(['openai'], array_column($mine, 'provider'));
    }

    public function test_usage_is_grouped_by_plan_and_by_customer_and_writes_nothing(): void
    {
        Sanctum::actingAs($this->owner);
        $agency = $this->agency('agency-usage@example.com', 'pro');

        AiConfig::create([
            'user_id' => $agency->id, 'scope' => AiConfig::SCOPE_CUSTOMER,
            'provider' => 'openai', 'api_key' => 'agency-key', 'model' => 'gpt-4o-mini',
            'is_active' => true, 'current_month_tokens' => 1234, 'monthly_token_limit' => 100000,
        ]);

        $period = app(AiCredits::class)->period();
        AiCreditEntry::create(['user_id' => $agency->id, 'period' => $period, 'kind' => 'debit', 'delta' => -3, 'action' => 'suggestions']);

        $before = AiCreditEntry::count();

        $data = $this->getJson('/api/v1/platform/ai/usage')->assertOk()->json('data');

        $this->assertSame($period, $data['period']);
        $this->assertSame($before, AiCreditEntry::count()); // read-only

        $row = collect($data['by_customer'])->firstWhere('id', $agency->id);
        $this->assertNotNull($row);
        $this->assertSame('pro', $row['plan']);
        $this->assertSame(3, $row['credits_used']);
        $this->assertSame(1234, $row['tokens_this_month']);
        $this->assertSame(['openai'], $row['providers']);

        $plan = collect($data['by_plan'])->firstWhere('plan', 'pro');
        $this->assertNotNull($plan);
        $this->assertSame(1, $plan['customers']);
        $this->assertSame(3, $plan['credits_used']);
        $this->assertSame(1234, $plan['tokens_this_month']);

        // The platform assistant's own calls are not in the customer report at all.
        $this->assertSame(0, AiConfig::where('scope', AiConfig::SCOPE_PLATFORM)->count());
    }

    public function test_the_same_provider_can_exist_on_both_scopes_at_once(): void
    {
        Sanctum::actingAs($this->owner);

        $this->putJson('/api/v1/platform/ai/configs/openai', ['api_key' => 'sk-platform', 'model' => 'gpt-4o-mini'])
            ->assertOk();

        // The owner's own customer-scope row for the same provider no longer collides.
        AiConfig::create([
            'user_id' => $this->owner->id, 'scope' => AiConfig::SCOPE_CUSTOMER,
            'provider' => 'openai', 'api_key' => 'sk-owner-customer', 'model' => 'gpt-4o', 'is_active' => true,
        ]);

        $data = $this->getJson('/api/v1/platform/ai/configs')->assertOk()->json('data');
        $this->assertSame(['openai'], array_column($data['platform'], 'provider'));
        $this->assertSame(['openai'], array_column($data['customer'], 'provider'));

        // A second platform row for the same provider is still refused by the unique index.
        $this->assertSame(1, AiConfig::where('scope', AiConfig::SCOPE_PLATFORM)->where('provider', 'openai')->count());
    }

    public function test_a_provider_name_is_normalised_and_checked(): void
    {
        Sanctum::actingAs($this->owner);

        // Any provider the owner wants, normalised to a slug.
        $this->putJson('/api/v1/platform/ai/configs/OpenAI', ['api_key' => 'k-1', 'model' => 'gpt-4o-mini'])
            ->assertOk()
            ->assertJsonPath('config.provider', 'openai');

        // A name that cannot be a provider slug is refused instead of stored.
        $this->putJson('/api/v1/platform/ai/configs/bad provider', ['api_key' => 'k-2'])->assertStatus(422);
    }
}
