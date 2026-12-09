<?php

namespace App\Services\Ai\Providers;

/**
 * One provider, one shape. The router asks a provider for a completion and gets text plus usage;
 * it never builds a provider-specific payload itself.
 */
interface ChatProvider
{
    public function name(): string;

    public function model(): string;

    public function isConfigured(): bool;

    /**
     * @param  array<int, array{role: string, content: string}>  $messages
     * @param  array{max_tokens?: int, temperature?: float}  $options
     * @return array{text: ?string, usage: array, model: string, provider: string}
     *
     * @throws \App\Exceptions\AiProviderException
     */
    public function chat(array $messages, array $options = []): array;

    /** @return array{status: string, latency_ms: int, provider: string} */
    public function testConnection(): array;
}
