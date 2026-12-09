<?php

namespace App\Services\Ai\Providers;

use App\Exceptions\AiProviderException;
use Illuminate\Support\Facades\Http;

/**
 * OpenAI chat completions, and the shape every OpenAI-compatible endpoint shares
 * (Groq, OpenRouter, DeepSeek, a self-hosted gateway).
 */
class OpenAiProvider extends BaseChatProvider
{
    public function name(): string
    {
        return 'openai';
    }

    public function chat(array $messages, array $options = []): array
    {
        $this->guard();

        $payload = [
            'model' => $this->model(),
            'messages' => $messages,
            'max_tokens' => $this->maxOutputTokens($options),
        ];

        if (isset($options['temperature'])) {
            $payload['temperature'] = (float) $options['temperature'];
        }

        if (! empty($options['json'])) {
            $payload['response_format'] = ['type' => 'json_object'];
        }

        $response = $this->http()
            ->withToken($this->apiKey)
            ->post(rtrim((string) $this->baseUrl, '/').$this->setting('chat_path', '/chat/completions'), $payload);

        $body = $this->decode($response);
        $text = $body['choices'][0]['message']['content'] ?? null;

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
            ->withToken($this->apiKey)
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
