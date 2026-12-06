<?php

namespace App\Services\Assistant;

use Illuminate\Support\Facades\Http;

/**
 * Talks to the configured model provider. The key lives in the environment or in
 * the owner's encrypted AI Center row; it is never logged and never echoed back,
 * and a provider error is reported by HTTP status only.
 */
class HttpAssistantGateway implements AssistantModelGateway
{
    private const DEFAULTS = [
        'openai' => 'gpt-4o-mini',
        'anthropic' => 'claude-3-5-sonnet-latest',
        'gemini' => 'gemini-flash-lite-latest',
        'custom' => 'gpt-4o-mini',
    ];

    private int $lastStatus = 0;

    public function __construct(
        private readonly string $providerName,
        private readonly ?string $modelName,
        private readonly string $apiKey,
        private readonly ?string $baseUrl = null,
        private readonly int $timeout = 45,
    ) {
    }

    public function provider(): string
    {
        return $this->providerName;
    }

    public function model(): ?string
    {
        return $this->modelName ?: (self::DEFAULTS[$this->providerName] ?? null);
    }

    public function complete(string $systemPrompt, string $userPrompt): string
    {
        $model = $this->model();

        // A provider that is briefly overloaded or rate limited is retried twice before the
        // owner is told it failed. A refusal (401/403/404) is never retried.
        $attempts = 0;
        while (true) {
            try {
                return match ($this->providerName) {
                    'openai' => $this->openAi('https://api.openai.com/v1', $model, $systemPrompt, $userPrompt),
                    'anthropic' => $this->anthropic($model, $systemPrompt, $userPrompt),
                    'gemini' => $this->gemini($model, $systemPrompt, $userPrompt),
                    'custom' => $this->openAi(rtrim((string) $this->baseUrl, '/'), $model, $systemPrompt, $userPrompt),
                    default => throw new AssistantProviderException("Unsupported assistant provider [{$this->providerName}]."),
                };
            } catch (AssistantProviderException $e) {
                $retryable = in_array($this->lastStatus, [408, 429, 500, 502, 503, 504], true);
                if (! $retryable || $attempts >= 2) {
                    throw $e;
                }
                $attempts++;
                usleep(600000 * $attempts);
            }
        }
    }

    private function openAi(string $base, ?string $model, string $system, string $user): string
    {
        if ($base === '') {
            throw new AssistantProviderException('The assistant endpoint URL is missing.');
        }

        $response = Http::withToken($this->apiKey)
            ->timeout($this->timeout)
            ->acceptJson()
            ->post("{$base}/chat/completions", [
                'model' => $model,
                'messages' => [
                    ['role' => 'system', 'content' => $system],
                    ['role' => 'user', 'content' => $user],
                ],
                'response_format' => ['type' => 'json_object'],
                'temperature' => 0.2,
            ]);

        $this->assertOk($response->status());

        return (string) ($response->json('choices.0.message.content') ?? '');
    }

    private function anthropic(?string $model, string $system, string $user): string
    {
        $response = Http::withHeaders([
            'x-api-key' => $this->apiKey,
            'anthropic-version' => '2023-06-01',
        ])->timeout($this->timeout)->acceptJson()->post('https://api.anthropic.com/v1/messages', [
            'model' => $model,
            'max_tokens' => 1500,
            'system' => $system,
            'messages' => [['role' => 'user', 'content' => $user]],
        ]);

        $this->assertOk($response->status());

        return (string) ($response->json('content.0.text') ?? '');
    }

    private function gemini(?string $model, string $system, string $user): string
    {
        $response = Http::timeout($this->timeout)->acceptJson()->post(
            "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent?key={$this->apiKey}",
            [
                'systemInstruction' => ['parts' => [['text' => $system]]],
                'contents' => [['role' => 'user', 'parts' => [['text' => $user]]]],
                'generationConfig' => ['responseMimeType' => 'application/json', 'temperature' => 0.2],
            ]
        );

        $this->assertOk($response->status());

        return (string) ($response->json('candidates.0.content.parts.0.text') ?? '');
    }

    /** A provider failure is reported by status. The body is never echoed: it can repeat request details. */
    private function assertOk(int $status): void
    {
        $this->lastStatus = $status;
        if ($status < 200 || $status >= 300) {
            throw new AssistantProviderException("The assistant provider [{$this->providerName}] answered HTTP {$status}.");
        }
    }
}
