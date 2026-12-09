<?php

namespace App\Services\Ai\Providers;

use App\Exceptions\AiProviderException;
use App\Models\AiConfig;

/**
 * The seam between routing and transport: given a provider name, a key, a model and an optional
 * base URL, hand back the object that knows how to talk to it. Routing code depends on this and on
 * ChatProvider, never on a provider class.
 */
class ChatProviderRegistry
{
    public function make(
        string $provider,
        string $apiKey,
        ?string $model = null,
        ?string $baseUrl = null,
        ?\Closure $client = null,
    ): ChatProvider
    {
        $provider = strtolower(trim($provider));

        if (! is_array(config('ai_providers.providers.'.$provider))) {
            throw new AiProviderException('provider_unknown', "Unknown AI provider: {$provider}.");
        }

        $model = trim((string) $model);
        if ($model === '') {
            $model = (string) config('ai_providers.providers.'.$provider.'.default_model', '');
        }

        $resolvedBase = rtrim((string) ($baseUrl ?: config('ai_providers.providers.'.$provider.'.base_url', '')), '/');

        return match ($provider) {
            'openai' => new OpenAiProvider($apiKey, $model, $resolvedBase, $client),
            'anthropic' => new AnthropicProvider($apiKey, $model, $resolvedBase, $client),
            'gemini' => new GeminiProvider($apiKey, $model, $resolvedBase, $client),
            'custom' => new OpenAiCompatibleProvider($apiKey, $model, $resolvedBase, $client),
        };
    }

    /** Build the provider for a stored AI configuration row (the router's usual entry point). */
    public function fromConfig(AiConfig $config, ?\Closure $client = null): ChatProvider
    {
        $metadata = (array) ($config->metadata ?? []);

        return $this->make(
            (string) $config->provider,
            (string) $config->api_key,
            (string) $config->model,
            $metadata['base_url'] ?? null,
            $client
        );
    }

    /** @return array<int, array{key: string, label: string, default_model: ?string}> */
    public function catalogue(): array
    {
        $out = [];

        foreach ((array) config('ai_providers.providers', []) as $key => $meta) {
            $out[] = [
                'key' => $key,
                'label' => (string) ($meta['label'] ?? $key),
                'default_model' => $meta['default_model'] ?? null,
            ];
        }

        return $out;
    }
}
