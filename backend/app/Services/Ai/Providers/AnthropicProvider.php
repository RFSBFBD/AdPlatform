<?php

namespace App\Services\Ai\Providers;

use App\Exceptions\AiProviderException;
use Illuminate\Support\Facades\Http;

/** Anthropic messages API: the system prompt is a top-level field, not a message. */
class AnthropicProvider extends BaseChatProvider
{
    public function name(): string
    {
        return 'anthropic';
    }

    public function chat(array $messages, array $options = []): array
    {
        $this->guard();

        $system = '';
        $conversation = [];

        foreach ($messages as $message) {
            if (($message['role'] ?? '') === 'system') {
                $system .= ($system === '' ? '' : "\n\n").$message['content'];

                continue;
            }

            $conversation[] = ['role' => $message['role'], 'content' => $message['content']];
        }

        $payload = [
            'model' => $this->model(),
            'max_tokens' => $this->maxOutputTokens($options),
            'messages' => $conversation,
        ];

        if ($system !== '') {
            $payload['system'] = $system;
        }

        if (isset($options['temperature'])) {
            $payload['temperature'] = (float) $options['temperature'];
        }

        $response = $this->http()
            ->withHeaders([
                'x-api-key' => $this->apiKey,
                'anthropic-version' => (string) $this->setting('version', '2023-06-01'),
            ])
            ->post(rtrim((string) $this->baseUrl, '/').$this->setting('chat_path', '/messages'), $payload);

        $body = $this->decode($response);
        $text = $body['content'][0]['text'] ?? null;

        if (! is_string($text)) {
            throw AiProviderException::badResponse($this->name());
        }

        return [
            'text' => $text,
            'usage' => (array) ($body['usage'] ?? []),
            'model' => (string) ($body['model'] ?? $this->model()),
            'provider' => $this->name(),
        ];
    }

    public function testConnection(): array
    {
        $this->guard();
        $start = microtime(true);

        $response = Http::acceptJson()
            ->withHeaders(['x-api-key' => $this->apiKey, 'anthropic-version' => (string) $this->setting('version', '2023-06-01')])
            ->timeout($this->timeout())
            ->get(rtrim((string) $this->baseUrl, '/').'/models');

        $this->decode($response);

        return [
            'status' => 'connected',
            'latency_ms' => (int) round((microtime(true) - $start) * 1000),
            'provider' => $this->name(),
        ];
    }
}
