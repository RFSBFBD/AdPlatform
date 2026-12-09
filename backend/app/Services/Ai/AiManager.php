<?php

namespace App\Services\Ai;

use App\Models\AiAuditLog;
use App\Models\AiConfig;
use App\Models\User;
use App\Services\Ai\Providers\ChatProvider;
use App\Services\Ai\Providers\ChatProviderRegistry;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

/**
 * The product's AI entry point: which config row applies to a user, credits, audit, and the parse of a
 * JSON reply. Talking to a provider is not done here; it goes through ChatProviderRegistry so every
 * provider shares one transport.
 */
class AiManager
{
    public function __construct(private readonly ChatProviderRegistry $providers) {}

    /**
     * Narration of an already computed evidence snapshot. Returns null when the configured key is a
     * placeholder/test key: canned demo text is never returned as if it were an analysis.
     */
    public function explainSuggestions(User $user, string $systemPrompt, string $userPrompt): ?array
    {
        $config = $this->getActiveConfig($user);
        if ($this->usesFakeProvider($config)) {
            return null;
        }
        return $this->executeAiCompletion($config, $systemPrompt, $userPrompt, 'explain_suggestions');
    }

    /**
     * Generic JSON completion for a caller that validates the reply itself (evidence claim selection).
     * Returns null for placeholder keys: canned text is never returned as if it were an analysis.
     */
    public function completeJson(User $user, string $systemPrompt, string $userPrompt, string $action): ?array
    {
        $config = $this->getActiveConfig($user);
        if ($this->usesFakeProvider($config)) {
            return null;
        }
        return $this->executeAiCompletion($config, $systemPrompt, $userPrompt, $action);
    }

    /**
     * Test connection to the configured AI provider with latency measurement.
     */
    public function testConnection(AiConfig $config): array
    {
        if (empty($config->api_key)) {
            throw new RuntimeException("API key is not configured.");
        }

        $result = $this->providerFor($config)->testConnection();

        if ($config->provider === 'custom') {
            $result['model'] = $config->model ?: 'custom-model';
            $result['base_url'] = $this->customBaseUrl($config);
        }

        return $result;
    }

    protected function executeAiCompletion(AiConfig $config, string $systemPrompt, string $userPrompt, string $action): array
    {
        // Enforce monthly token limits if configured
        if ($config->monthly_token_limit && $config->current_month_tokens >= $config->monthly_token_limit) {
            throw new RuntimeException("Monthly AI token limit reached ({$config->monthly_token_limit} tokens). Adjust your limit in AI Center settings.");
        }

        // Plan credits: debited before the call, hard stop when the month is used up, refunded if the call fails.
        $user = $config->user ?? User::find($config->user_id);
        $credits = app(\App\Services\Billing\AiCredits::class);
        $debit = $credits->spend($user, $action, ['provider' => $config->provider]);

        if ($this->usesFakeProvider($config)) {
            // A fake/test provider never produces a completion. The narrator checks usesFakeProvider()
            // before calling this and falls back to deterministic order, so reaching here with a mock
            // key means a caller skipped that guard. Refuse instead of inventing canned text.
            $credits->refund($debit, 'no_completion');
            throw new RuntimeException('A fake or placeholder AI key cannot produce a completion.');
        }

        try {
            $completion = $this->providerFor($config)->chat([
                ['role' => 'system', 'content' => $systemPrompt],
                ['role' => 'user', 'content' => $userPrompt],
            ], ['json' => true, 'max_tokens' => 1024]);

            $tokensUsed = $this->tokensUsed($config->provider, (array) ($completion['usage'] ?? []));
            $content = $this->decodeJson((string) $completion['text']);
        } catch (\Throwable $e) {
            $credits->refund($debit, 'provider_call_failed');
            Log::error("AI provider [{$config->provider}] failed: " . $e->getMessage());
            throw new RuntimeException("AI provider [{$config->provider}] request failed: " . $e->getMessage(), 0, $e);
        }

        // Track usage & audit
        $config->increment('current_month_tokens', $tokensUsed);

        AiAuditLog::create([
            'user_id' => $config->user_id,
            'provider' => $config->provider,
            'action' => $action,
            'prompt_tokens' => (int) ($tokensUsed * 0.6),
            'completion_tokens' => (int) ($tokensUsed * 0.4),
            'total_tokens' => $tokensUsed,
            'estimated_cost' => round(($tokensUsed / 1000) * 0.005, 4),
            'metadata' => ['model' => $config->model, 'credits' => $debit ? -$debit->delta : 0],
        ]);

        return [
            'data' => $content,
            'tokens_used' => $tokensUsed,
            'model' => $config->model,
            'provider' => $config->provider,
        ];
    }

    /** The provider object for a config row, wired with this tenant's endpoint policy. */
    protected function providerFor(AiConfig $config): ChatProvider
    {
        $custom = $config->provider === 'custom';
        $baseUrl = $custom ? $this->customBaseUrl($config) : '';
        $userSupplied = $custom && ! empty(rtrim((string) ($config->metadata['base_url'] ?? ''), '/'));

        return $this->providers->fromConfig(
            $config,
            fn () => $this->pinned($baseUrl, $userSupplied)->acceptJson()->timeout(30)
        );
    }

    /** A custom config with no endpoint of its own talks to OpenAI's compatible API. */
    protected function customBaseUrl(AiConfig $config): string
    {
        $baseUrl = rtrim((string) ($config->metadata['base_url'] ?? ''), '/');

        return $baseUrl !== '' ? $baseUrl : 'https://api.openai.com/v1';
    }

    /** Tokens reported by the provider, with the historical estimate as the fallback. */
    protected function tokensUsed(string $provider, array $usage): int
    {
        return match ($provider) {
            'anthropic' => (int) (($usage['input_tokens'] ?? 200) + ($usage['output_tokens'] ?? 150)),
            'gemini' => (int) ($usage['totalTokenCount'] ?? 350),
            default => (int) ($usage['total_tokens'] ?? 350),
        };
    }

    /** A JSON reply, with or without a markdown fence around it. */
    protected function decodeJson(string $text): array
    {
        $clean = preg_replace('/^```(?:json)?\s*|\s*```$/m', '', trim($text));

        return json_decode((string) $clean, true) ?: [];
    }

    /**
     * Fake provider mode (canned output) exists only for isolated tests. It is decided server-side by the
     * environment, never by what the user typed as a key: outside `testing` a mock-looking or empty key is
     * rejected and no analysis is produced.
     */
    protected function usesFakeProvider(AiConfig $config): bool
    {
        $key = (string) $config->api_key;
        $looksFake = $key === '' || str_starts_with($key, 'mock_') || str_starts_with($key, 'sk-mock-');
        if (!$looksFake) {
            return false;
        }
        if (app()->environment('testing') || (config('ai.allow_fake_provider', false) && !app()->environment('production'))) {
            return true;
        }
        throw new RuntimeException('This AI provider has no valid API key. Fake or placeholder keys are rejected outside the testing environment, so no analysis was produced.');
    }

    protected function getActiveConfig(User $user): AiConfig
    {
        // Strictly per-scope and, for a customer, strictly per-user: never borrow another tenant's
        // AI configuration or key, and never let a customer's credits pay for the owner's own calls.
        $query = AiConfig::where('is_active', true);
        if ($user->tenant()->isPlatformAdmin()) {
            $query->where('scope', AiConfig::SCOPE_PLATFORM); // platform rows carry no user_id
        } else {
            $query->where('scope', AiConfig::SCOPE_CUSTOMER)->where('user_id', $user->tenantId());
        }
        $config = $query->first();

        if (!$config) {
            throw new RuntimeException('No active AI provider is configured for your account. Add one in AI settings first.');
        }

        return $config;
    }

    /**
     * User-supplied endpoints must be public https hosts. The resolved IP is pinned for the
     * request and redirects are off, so the check cannot be bypassed after validation.
     * The built-in OpenAI default is a constant and is not user-supplied.
     */
    private function pinned(string $baseUrl, bool $custom): \Illuminate\Http\Client\PendingRequest
    {
        if (! $custom) {
            return Http::withoutRedirecting(); // built-in constant OpenAI URL, not user-supplied
        }

        try {
            $t = \App\Support\OutboundUrlGuard::assertPublicHttps($baseUrl);
        } catch (\InvalidArgumentException $e) {
            throw new RuntimeException('The saved endpoint URL is not allowed: ' . $e->getMessage());
        }

        return Http::withoutRedirecting()->withOptions([
            'curl' => [CURLOPT_RESOLVE => ["{$t['host']}:443:{$t['ip']}"]],
        ]);
    }
}
