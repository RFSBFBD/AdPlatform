<?php

namespace Tests\Feature;

use App\Exceptions\AiProviderException;
use App\Services\Ai\Providers\ChatProviderRegistry;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * The transport layer for AI providers: the request each provider receives, the text parsed back,
 * and the rule that a failure never carries the key into a message a person can read.
 */
class AiProviderLayerTest extends TestCase
{
    private function registry(): ChatProviderRegistry
    {
        return app(ChatProviderRegistry::class);
    }

    public function test_openai_sends_the_messages_and_returns_the_text(): void
    {
        Http::fake([
            'api.openai.com/*' => Http::response([
                'choices' => [['message' => ['content' => 'تمام']]],
                'usage' => ['total_tokens' => 12],
                'model' => 'gpt-4o-mini',
            ]),
        ]);

        $result = $this->registry()->make('openai', 'sk-test', 'gpt-4o-mini')->chat([
            ['role' => 'system', 'content' => 'أنت مساعد'],
            ['role' => 'user', 'content' => 'مرحبا'],
        ]);

        $this->assertSame('تمام', $result['text']);
        $this->assertSame('openai', $result['provider']);

        Http::assertSent(function ($request) {
            return str_ends_with($request->url(), '/v1/chat/completions')
                && $request['model'] === 'gpt-4o-mini'
                && $request['messages'][1]['content'] === 'مرحبا'
                && $request->hasHeader('Authorization', 'Bearer sk-test');
        });
    }

    public function test_anthropic_hoists_the_system_prompt_out_of_the_messages(): void
    {
        Http::fake([
            'api.anthropic.com/*' => Http::response([
                'content' => [['type' => 'text', 'text' => 'أهلاً']],
                'usage' => ['input_tokens' => 4],
                'model' => 'claude-3-5-sonnet-latest',
            ]),
        ]);

        $result = $this->registry()->make('anthropic', 'sk-ant-test')->chat([
            ['role' => 'system', 'content' => 'قواعد'],
            ['role' => 'user', 'content' => 'سؤال'],
        ]);

        $this->assertSame('أهلاً', $result['text']);

        Http::assertSent(function ($request) {
            return str_ends_with($request->url(), '/v1/messages')
                && $request['system'] === 'قواعد'
                && count($request['messages']) === 1
                && $request->hasHeader('x-api-key', 'sk-ant-test');
        });
    }

    public function test_gemini_puts_the_model_and_the_key_in_the_url(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [['content' => ['parts' => [['text' => 'رد']]]]],
                'usageMetadata' => ['totalTokenCount' => 9],
            ]),
        ]);

        $result = $this->registry()->make('gemini', 'gm-test', 'gemini-1.5-flash')->chat([
            ['role' => 'user', 'content' => 'هاي'],
        ]);

        $this->assertSame('رد', $result['text']);

        Http::assertSent(function ($request) {
            return str_contains($request->url(), 'models/gemini-1.5-flash:generateContent')
                && str_contains($request->url(), 'key=gm-test')
                && $request['contents'][0]['parts'][0]['text'] === 'هاي';
        });
    }

    public function test_a_custom_endpoint_uses_the_base_url_it_is_given(): void
    {
        Http::fake([
            'llm.example.test/*' => Http::response(['choices' => [['message' => ['content' => 'ok']]]]),
        ]);

        $provider = $this->registry()->make('custom', 'key-1', 'llama-3', 'https://llm.example.test/v1');

        $this->assertSame('custom', $provider->name());
        $this->assertSame('ok', $provider->chat([['role' => 'user', 'content' => 'hi']])['text']);

        Http::assertSent(fn ($request) => str_starts_with($request->url(), 'https://llm.example.test/v1/chat/completions'));
    }

    public function test_a_refusal_names_the_status_and_never_the_key(): void
    {
        Http::fake(['api.openai.com/*' => Http::response(['error' => ['message' => 'bad key sk-secret']], 401)]);

        try {
            $this->registry()->make('openai', 'sk-secret-value')->chat([['role' => 'user', 'content' => 'x']]);
            $this->fail('The provider refusal did not raise.');
        } catch (AiProviderException $e) {
            $this->assertSame('provider_rejected', $e->reason);
            $this->assertStringContainsString('401', $e->getMessage());
            $this->assertStringNotContainsString('sk-secret-value', $e->getMessage());
        }
    }

    public function test_a_provider_without_a_key_refuses_before_any_request(): void
    {
        Http::fake();

        try {
            $this->registry()->make('openai', '')->chat([['role' => 'user', 'content' => 'x']]);
            $this->fail('An empty key did not raise.');
        } catch (AiProviderException $e) {
            $this->assertSame('provider_not_configured', $e->reason);
        }

        Http::assertNothingSent();
    }

    public function test_the_registry_lists_four_providers_and_refuses_an_unknown_one(): void
    {
        $keys = array_column($this->registry()->catalogue(), 'key');
        $this->assertSame(['openai', 'anthropic', 'gemini', 'custom'], $keys);

        $this->expectException(AiProviderException::class);
        $this->registry()->make('nope', 'key');
    }
}
