<?php

namespace Tests\Feature;

use App\Models\AiConfig;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PlatformAiChatTest extends TestCase
{
    use DatabaseTransactions;

    private User $boss;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
        config(['platform.admin_emails' => ['boss-ai@example.com']]);
        $this->boss = User::create(['name' => 'boss', 'email' => 'boss-ai@example.com', 'password' => 'Password123!', 'status' => 'active']);
        $this->boss->assignRole('Owner');
    }

    private function openAiReply(array $content): array
    {
        return [
            'choices' => [['message' => ['content' => json_encode($content)]]],
            'usage' => ['total_tokens' => 42],
        ];
    }

    public function test_status_and_chat_need_a_real_key(): void
    {
        Sanctum::actingAs($this->boss);
        $this->getJson('/api/v1/platform/ai/status')->assertOk()->assertJsonPath('data.configured', false);

        AiConfig::create([
            'user_id' => $this->boss->id, 'scope' => AiConfig::SCOPE_PLATFORM, 'provider' => 'openai', 'api_key' => 'mock_key', 'is_active' => true,
        ]);
        $this->postJson('/api/v1/platform/ai/chat', ['message' => 'كم وكالة عندي؟'])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'AI_NOT_CONFIGURED');
    }

    public function test_chat_runs_tool_loop_and_answers(): void
    {
        Sanctum::actingAs($this->boss);
        AiConfig::create([
            'user_id' => $this->boss->id, 'scope' => AiConfig::SCOPE_PLATFORM, 'provider' => 'openai', 'api_key' => 'sk-real-looking-key', 'is_active' => true,
        ]);
        User::create(['name' => 'Agency One', 'email' => 'a1@example.com', 'password' => 'Password123!', 'status' => 'pending'])
            ->assignRole('Agency');

        Http::fake([
            'api.openai.com/*' => Http::sequence()
                ->push($this->openAiReply(['tool' => 'overview', 'args' => []]))
                ->push($this->openAiReply(['answer' => 'عندك وكالة واحدة قيد الانتظار.'])),
        ]);

        $this->postJson('/api/v1/platform/ai/chat', ['message' => 'how many agencies?'])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.answer', 'عندك وكالة واحدة قيد الانتظار.')
            ->assertJsonPath('data.tools_used.0', 'overview');
    }

    public function test_chat_is_owner_only(): void
    {
        $agency = User::create(['name' => 'a', 'email' => 'ag-ai@example.com', 'password' => 'Password123!', 'status' => 'active']);
        $agency->assignRole('Agency');
        Sanctum::actingAs($agency);

        // The owner surface answers 404 to anyone else.
        $this->getJson('/api/v1/platform/ai/status')->assertStatus(404);
        $this->postJson('/api/v1/platform/ai/chat', ['message' => 'hi'])->assertStatus(404);
    }
}
