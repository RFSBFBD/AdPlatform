<?php

namespace App\Services\Assistant;

use App\Models\AiConfig;
use App\Models\User;

/**
 * The single place that decides which model the assistant talks to.
 *
 * 1. Environment (ASSISTANT_PROVIDER + ASSISTANT_API_KEY) wins when both are set.
 * 2. Otherwise the provider the owner saved in AI Center (his own key, encrypted) is used.
 * 3. Otherwise the assistant says it has no key; it never invents an answer.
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

        $row = AiConfig::where('user_id', $owner->tenantId())->where('is_active', true)->first();
        $rowKey = trim((string) ($row?->api_key ?? ''));
        $usable = $row !== null && $rowKey !== '' && ! str_starts_with($rowKey, 'mock_') && ! str_starts_with($rowKey, 'sk-mock-');

        return [
            'configured' => $usable,
            'provider' => $usable ? (string) $row->provider : null,
            'model' => $usable ? ($row->model ?: null) : null,
            'source' => 'ai_center',
            'api_key' => $usable ? $rowKey : '',
            'base_url' => $usable ? (($row->metadata['base_url'] ?? null) ?: null) : null,
        ];
    }
}
