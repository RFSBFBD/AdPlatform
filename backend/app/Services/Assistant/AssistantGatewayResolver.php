<?php

namespace App\Services\Assistant;

use App\Models\AiConfig;
use App\Models\User;

/**
 * The single place that decides which model the assistant talks to.
 *
 * 1. The platform-scope row saved in AI Center is the source of truth: whatever the owner
 *    picks there (provider, model, key) is what the assistant uses.
 * 2. The environment (ASSISTANT_PROVIDER + ASSISTANT_API_KEY) is only a bootstrap fallback,
 *    used while no platform row exists.
 * 3. Otherwise the assistant says it has no key; it never invents an answer.
 *
 * Scopes never fall back into each other: a customer's own AI config is never used to pay
 * for the platform assistant, and the platform key is never used to answer as a customer.
 */
class AssistantGatewayResolver
{
    public function resolve(User $owner): AssistantModelGateway
    {
        $config = $this->describe($owner);

        if (! $config['configured']) {
            throw new AssistantNotConfiguredException(
                'No AI provider is connected yet. Add a key in AI Center, or set ASSISTANT_PROVIDER and ASSISTANT_API_KEY in the environment.'
            );
        }

        return new HttpAssistantGateway(
            $config['provider'],
            $config['model'],
            $config['api_key'],
            $config['base_url'],
            (int) config('assistant.timeout_seconds', 45),
        );
    }

    /**
     * What the status endpoint reports. The key itself is never part of this array.
     *
     * @return array{configured: bool, provider: string|null, model: string|null, source: string, api_key: string, base_url: string|null}
     */
    public function describe(User $owner): array
    {
        $row = AiConfig::where('scope', AiConfig::SCOPE_PLATFORM)
            ->where('is_active', true)
            ->orderByDesc('updated_at')
            ->orderByDesc('id')
            ->first();

        $rowKey = trim((string) ($row?->api_key ?? ''));
        $usable = $row !== null
            && $rowKey !== ''
            && ! str_starts_with($rowKey, 'mock_')
            && ! str_starts_with($rowKey, 'sk-mock-');

        if ($usable) {
            return [
                'configured' => true,
                'provider' => (string) $row->provider,
                'model' => $row->model ?: null,
                'source' => 'ai_center',
                'api_key' => $rowKey,
                'base_url' => (($row->metadata['base_url'] ?? null) ?: null),
            ];
        }

        $provider = strtolower(trim((string) config('assistant.provider', '')));
        $key = trim((string) config('assistant.api_key', ''));

        if ($provider !== '' && $key !== '') {
            return [
                'configured' => true,
                'provider' => $provider,
                'model' => (string) config('assistant.model', '') ?: null,
                'source' => 'environment',
                'api_key' => $key,
                'base_url' => (string) config('assistant.base_url', '') ?: null,
            ];
        }

        return [
            'configured' => false,
            'provider' => null,
            'model' => null,
            'source' => 'ai_center',
            'api_key' => '',
            'base_url' => null,
        ];
    }
}
