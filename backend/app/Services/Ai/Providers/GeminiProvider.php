<?php

namespace App\Services\Ai\Providers;

use App\Exceptions\AiProviderException;
use Illuminate\Support\Facades\Http;

/** Google Generative Language API. The model and the key are both part of the URL. */
class GeminiProvider extends BaseChatProvider
{
    public function name(): string
    {
        return 'gemini';
    }

    public function chat(array $messages, array $options = []): array
    {
        $this->guard();

        $contents = [];
        $system = '';

        foreach ($messages as $message) {
            if (($message['role'] ?? '') === 'system') {
                $system .= ($system === '' ? '' : "\n\n").$message['content'];

                continue;
            }

            $contents[] = [
                'role' => ($message['role'] ?? 'user') === 'assistant' ? 'model' : 'user',
                'parts' => [['text' => $message['content']]],
            ];
        }

        $payload = [
            'contents' => $contents,
            'generationConfig' => ['maxOutputTokens' => $this->maxOutputTokens($options)],
        ];

        if ($system !== '') {
            $payload['systemInstruction'] = ['parts' => [['text' => $system]]];
        }

        if (isset($options['temperature'])) {
            $payload['generationConfig']['temperature'] = (float) $options['temperature'];
        }

        if (! empty($options['json'])) {
            $payload['generationConfig']['responseMimeType'] = 'application/json';
        }

        $path = str_replace('{model}', rawurlencode($this->model()), (string) $this->setting('chat_path', '/models/{model}:generateContent'));

        $response = $this->http()->post(
            rtrim((string) $this->baseUrl, '/').$path.'?key='.urlencode($this->apiKey),
            $payload
        );

        $body = $this->decode($response);
        $text = $body['candidates'][0]['content']['parts'][0]['text'] ?? null;

        if (! is_string($text)) {
            throw AiProviderException::badResponse($this->name());
        }

        return [
            'text' => $text,
            'usage' => (array) ($body['usageMetadata'] ?? []),
            'model' => $this->model(),
            'provider' => $this->name(),
        ];
    }

    public function testConnection(): array
    {
        $this->guard();
        $start = microtime(true);

        $response = Http::acceptJson()
            ->timeout($this->timeout())
            ->get(rtrim((string) $this->baseUrl, '/').'/models?key='.urlencode($this->apiKey));

        $this->decode($response);

        return [
            'status' => 'connected',
            'latency_ms' => (int) round((microtime(true) - $start) * 1000),
            'provider' => $this->name(),
        ];
    }
}
