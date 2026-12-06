<?php

namespace Tests\Feature;

use App\Models\AiConfig;
use App\Models\AssistantConversation;
use App\Models\AssistantMessage;
use App\Models\ConnectedAdAccount;
use App\Models\User;
use App\Services\Assistant\AssistantGatewayResolver;
use App\Services\Assistant\AssistantModelGateway;
use App\Services\Assistant\AssistantProviderException;
use App\Services\Assistant\PlatformAssistantTools;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** A scripted model: returns the queued replies in order and keeps every prompt it was given. */
class ScriptedAssistantGateway implements AssistantModelGateway
{
    /** @var string[] */
    public array $prompts = [];

    /** @param string[] $replies */
    public function __construct(private array $replies)
    {
    }

    public function complete(string $systemPrompt, string $userPrompt): string
    {
        $this->prompts[] = $userPrompt;
        $next = array_shift($this->replies);

        if ($next === null) {
            throw new AssistantProviderException('The assistant provider [scripted] answered HTTP 500.');
        }

        return $next;
    }

    public function provider(): string
    {
        return 'scripted';
    }

    public function model(): ?string
    {
        return 'scripted-1';
    }
}

class PlatformAssistantTest extends TestCase
{
    use DatabaseTransactions;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
        config(['platform.admin_emails' => ['owner-assistant@example.com']]);
        config(['assistant.provider' => '', 'assistant.api_key' => '']);
        $this->owner = User::create([
            'name' => 'owner', 'email' => 'owner-assistant@example.com', 'password' => 'Password123!', 'status' => 'active',
        ]);
        $this->owner->assignRole('Owner');
    }

    private function script(ScriptedAssistantGateway $gateway): ScriptedAssistantGateway
    {
        $this->app->instance(AssistantGatewayResolver::class, new class($gateway) extends AssistantGatewayResolver
        {
            public function __construct(private AssistantModelGateway $gateway)
            {
            }

            public function resolve(User $owner): AssistantModelGateway
            {
                return $this->gateway;
            }
        });

        return $gateway;
    }

    private function agency(string $email = 'agency-assistant@example.com'): User
    {
        $u = User::create(['name' => 'Agency', 'email' => $email, 'password' => 'Password123!', 'status' => 'active']);
        $u->assignRole('Agency');

        return $u;
    }

    public function test_every_endpoint_answers_not_found_to_a_non_owner(): void
    {
        $agency = $this->agency();
        Sanctum::actingAs($agency);

        $conversation = AssistantConversation::create(['user_id' => $this->owner->id, 'title' => 'owner chat']);

        $this->getJson('/api/v1/platform/assistant/status')->assertStatus(404);
        $this->getJson('/api/v1/platform/assistant/conversations')->assertStatus(404);
        $this->postJson('/api/v1/platform/assistant/conversations', [])->assertStatus(404);
        $this->getJson("/api/v1/platform/assistant/conversations/{$conversation->id}")->assertStatus(404);
        $this->deleteJson("/api/v1/platform/assistant/conversations/{$conversation->id}")->assertStatus(404);
        $this->postJson("/api/v1/platform/assistant/conversations/{$conversation->id}/messages", ['message' => 'hi'])->assertStatus(404);

        // Nothing was created or read for the agency account.
        $this->assertSame(1, AssistantConversation::count());
        $this->assertSame(0, AssistantMessage::count());
    }

    public function test_a_guest_is_rejected(): void
    {
        $this->getJson('/api/v1/platform/assistant/conversations')->assertStatus(401);
        $this->postJson('/api/v1/platform/assistant/conversations', [])->assertStatus(401);
    }

    public function test_without_a_key_the_assistant_refuses_instead_of_inventing_an_answer(): void
    {
        Sanctum::actingAs($this->owner);

        $this->getJson('/api/v1/platform/assistant/status')
            ->assertOk()
            ->assertJsonPath('data.configured', false);

        $id = $this->postJson('/api/v1/platform/assistant/conversations', [])->assertStatus(201)->json('data.id');

        $this->postJson("/api/v1/platform/assistant/conversations/{$id}/messages", ['message' => 'كم وكالة عندي؟'])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'AI_NOT_CONFIGURED');

        // The question is not stored with a made-up answer next to it.
        $this->assertSame(0, AssistantMessage::count());
    }

    public function test_a_question_is_answered_from_a_tool_and_the_trace_is_saved(): void
    {
        Sanctum::actingAs($this->owner);
        $this->agency('agency-one@example.com');
        ConnectedAdAccount::create([
            'user_id' => $this->owner->id, 'provider' => 'meta', 'external_account_id' => 'act_1',
            'account_name' => 'Meta One', 'currency' => 'EGP', 'status' => 'active',
            'access_token' => 'token-value',
        ]);

        $gateway = $this->script(new ScriptedAssistantGateway([
            json_encode(['tool' => 'platform_overview', 'args' => []]),
            json_encode(['answer' => 'عندك وكالة واحدة متوصلة بحساب إعلاني واحد على ميتا.']),
        ]));

        $id = $this->postJson('/api/v1/platform/assistant/conversations', [])->assertStatus(201)->json('data.id');

        $response = $this->postJson("/api/v1/platform/assistant/conversations/{$id}/messages", ['message' => 'كم وكالة عندي؟'])
            ->assertOk()
            ->assertJsonPath('data.message.tools.0', 'platform_overview')
            ->assertJsonPath('data.message.role', 'assistant');

        $this->assertStringContainsString('وكالة واحدة', $response->json('data.message.content'));

        // The tool really ran: its result (the agency count) was handed back to the model.
        $this->assertCount(2, $gateway->prompts);
        $this->assertStringContainsString('نتيجة الأداة platform_overview', $gateway->prompts[1]);
        $this->assertStringContainsString('"agencies":1', $gateway->prompts[1]);
        $this->assertStringContainsString('"connected_ad_accounts":1', $gateway->prompts[1]);

        $stored = AssistantConversation::find($id);
        $this->assertSame(2, $stored->messages()->count());
        $this->assertSame(['platform_overview'], $stored->messages()->where('role', 'assistant')->first()->tools);
        $this->assertSame('كم وكالة عندي؟', $stored->title);
    }

    public function test_the_model_cannot_call_a_tool_that_is_not_on_the_read_only_list(): void
    {
        Sanctum::actingAs($this->owner);
        $this->script(new ScriptedAssistantGateway([
            json_encode(['tool' => 'delete_agency', 'args' => ['id' => 1]]),
        ]));

        $id = $this->postJson('/api/v1/platform/assistant/conversations', [])->assertStatus(201)->json('data.id');

        $this->postJson("/api/v1/platform/assistant/conversations/{$id}/messages", ['message' => 'امسح وكالة'])
            ->assertStatus(502)
            ->assertJsonPath('error.code', 'AI_BAD_REPLY');

        $this->assertSame(0, AssistantMessage::where('role', 'assistant')->count());
        $this->assertDatabaseHas('users', ['email' => 'owner-assistant@example.com']);
    }

    public function test_the_tool_list_is_exactly_the_read_only_list(): void
    {
        // A closed list: adding a write tool has to be a deliberate edit here too.
        $this->assertSame([
            'platform_overview',
            'list_agencies',
            'agency_detail',
            'plans',
            'discount_codes',
            'admin_inbox',
            'trial_claims',
            'site_analytics',
            'subscriptions_expiring',
            'optimization_runs',
            'sync_health',
        ], PlatformAssistantTools::names());

        foreach (['delete_agency', 'update_plan', 'grant_trial', 'suspend_agency', 'run_sync', 'send_email', 'charge_card'] as $forbidden) {
            $this->assertNotContains($forbidden, PlatformAssistantTools::names());
        }
    }

    public function test_another_owner_cannot_open_or_delete_this_owners_conversation(): void
    {
        config(['platform.admin_emails' => ['owner-assistant@example.com', 'second-owner@example.com']]);
        $second = User::create(['name' => 'second', 'email' => 'second-owner@example.com', 'password' => 'Password123!', 'status' => 'active']);
        $second->assignRole('Owner');

        $mine = AssistantConversation::create(['user_id' => $this->owner->id, 'title' => 'خاصة']);
        AssistantMessage::create(['conversation_id' => $mine->id, 'role' => 'user', 'content' => 'سر']);

        Sanctum::actingAs($second);
        $this->getJson("/api/v1/platform/assistant/conversations/{$mine->id}")->assertStatus(404);
        $this->deleteJson("/api/v1/platform/assistant/conversations/{$mine->id}")->assertStatus(404);
        $this->postJson("/api/v1/platform/assistant/conversations/{$mine->id}/messages", ['message' => 'hi'])->assertStatus(404);

        // The second owner's list does not show the first owner's chat.
        $this->getJson('/api/v1/platform/assistant/conversations')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $this->assertSame(1, AssistantConversation::count());
    }

    public function test_conversations_are_saved_and_listed_newest_first(): void
    {
        Sanctum::actingAs($this->owner);
        $this->script(new ScriptedAssistantGateway([
            json_encode(['answer' => 'أهلاً']),
            json_encode(['answer' => 'تمام']),
        ]));

        $first = $this->postJson('/api/v1/platform/assistant/conversations', [])->json('data.id');
        $this->postJson("/api/v1/platform/assistant/conversations/{$first}/messages", ['message' => 'سؤال أول'])->assertOk();
        sleep(1);
        $second = $this->postJson('/api/v1/platform/assistant/conversations', [])->json('data.id');
        $this->postJson("/api/v1/platform/assistant/conversations/{$second}/messages", ['message' => 'سؤال تاني'])->assertOk();

        $list = $this->getJson('/api/v1/platform/assistant/conversations')->assertOk()->json('data');
        $this->assertSame([$second, $first], array_column($list, 'id'));
        $this->assertSame('سؤال تاني', $list[0]['title']);
        $this->assertSame(2, $list[0]['message_count']);

        $shown = $this->getJson("/api/v1/platform/assistant/conversations/{$first}")->assertOk()->json('data.messages');
        $this->assertSame(['user', 'assistant'], array_column($shown, 'role'));

        $this->deleteJson("/api/v1/platform/assistant/conversations/{$first}")->assertOk();
        $this->getJson("/api/v1/platform/assistant/conversations/{$first}")->assertStatus(404);
    }

    public function test_an_empty_conversation_is_not_listed(): void
    {
        Sanctum::actingAs($this->owner);
        $this->script(new ScriptedAssistantGateway([json_encode(['answer' => 'أهلاً'])]));

        $empty = $this->postJson('/api/v1/platform/assistant/conversations', [])->json('data.id');
        $used = $this->postJson('/api/v1/platform/assistant/conversations', [])->json('data.id');
        $this->postJson("/api/v1/platform/assistant/conversations/{$used}/messages", ['message' => 'سؤال'])->assertOk();

        $list = $this->getJson('/api/v1/platform/assistant/conversations')->assertOk()->json('data');
        $this->assertSame([$used], array_column($list, 'id'));

        // The empty one is only hidden, not deleted.
        $this->assertSame(1, AssistantConversation::whereKey($empty)->count());
    }

    public function test_the_provider_comes_from_the_environment_and_the_key_is_never_returned(): void
    {
        Sanctum::actingAs($this->owner);
        config(['assistant.provider' => 'gemini', 'assistant.api_key' => 'AIza-secret-value', 'assistant.model' => 'gemini-2.0-flash']);

        $response = $this->getJson('/api/v1/platform/assistant/status')
            ->assertOk()
            ->assertJsonPath('data.configured', true)
            ->assertJsonPath('data.provider', 'gemini')
            ->assertJsonPath('data.source', 'environment');

        $this->assertStringNotContainsString('AIza-secret-value', $response->getContent());
    }

    public function test_the_ai_center_key_is_used_when_the_environment_has_none(): void
    {
        Sanctum::actingAs($this->owner);
        AiConfig::create(['user_id' => $this->owner->id, 'scope' => AiConfig::SCOPE_PLATFORM, 'provider' => 'openai', 'api_key' => 'sk-owner-key', 'model' => 'gpt-4o-mini', 'is_active' => true]);

        $this->getJson('/api/v1/platform/assistant/status')
            ->assertOk()
            ->assertJsonPath('data.configured', true)
            ->assertJsonPath('data.source', 'ai_center')
            ->assertJsonPath('data.provider', 'openai');
    }

    public function test_a_provider_failure_is_reported_without_echoing_the_response(): void
    {
        Sanctum::actingAs($this->owner);
        config(['assistant.provider' => 'openai', 'assistant.api_key' => 'sk-leaky-key']);

        // The provider refuses and its body repeats the key: the endpoint reports the status only.
        Http::fake([
            'api.openai.com/*' => Http::response(['error' => ['message' => 'Incorrect API key provided: sk-leaky-key']], 401),
        ]);

        $id = $this->postJson('/api/v1/platform/assistant/conversations', [])->json('data.id');
        $response = $this->postJson("/api/v1/platform/assistant/conversations/{$id}/messages", ['message' => 'مرحبا']);

        $response->assertStatus(502)->assertJsonPath('error.code', 'AI_PROVIDER_ERROR');
        $this->assertStringNotContainsString('sk-leaky-key', $response->getContent());
        $this->assertStringContainsString('HTTP 401', $response->json('error.message'));
    }
}
