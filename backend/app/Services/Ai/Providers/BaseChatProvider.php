<?php

namespace App\Services\Ai\Providers;

use App\Exceptions\AiProviderException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

/** Shared plumbing: configuration lookup, the key guard, timeouts, and error translation. */
abstract class BaseChatProvider implements ChatProvider
{
    /**
     * @param  (\Closure(): \Illuminate\Http\Client\PendingRequest)|null  $client
     *         How to build the HTTP client. The caller that owns the endpoint policy passes it in, so a
     *         user-supplied base URL keeps its guard (no redirects, resolved IP pinned) without this
     *         class knowing about tenancy.
     */
    public function __construct(
        protected readonly string $apiKey,
        protected readonly string $model,
        protected readonly ?string $baseUrl = null,
        protected readonly ?\Closure $client = null,
    ) {}

    public function model(): string
    {
        return $this->model !== '' ? $this->model : (string) $this->setting('default_model', '');
    }

    public function isConfigured(): bool
    {
        return trim($this->apiKey) !== '' && trim($this->baseUrl ?? '') !== '';
    }

    protected function guard(): void
    {
        if (trim($this->apiKey) === '') {
            throw AiProviderException::notConfigured($this->name());
        }

        if (trim((string) $this->baseUrl) === '') {
            throw new AiProviderException('provider_not_configured', "The {$this->name()} endpoint is not configured.");
        }
    }

    protected function setting(string $key, mixed $default = null): mixed
    {
        return config('ai_providers.providers.'.$this->name().'.'.$key, $default);
    }

    protected function timeout(): int
    {
        return (int) config('ai_providers.timeout_seconds', 30);
    }

    protected function maxOutputTokens(array $options): int
    {
        return (int) ($options['max_tokens'] ?? config('ai_providers.max_output_tokens', 1024));
    }

    /** Translate a failed response into a safe exception and return the decoded body otherwise. */
    protected function decode(Response $response): array
    {
        if ($response->failed()) {
            throw AiProviderException::rejected($this->name(), $response->status());
        }

        $body = $response->json();

        if (! is_array($body)) {
            throw AiProviderException::badResponse($this->name());
        }

        return $body;
    }

    protected function http(): \Illuminate\Http\Client\PendingRequest
    {
        if ($this->client !== null) {
            return ($this->client)();
        }

        return Http::acceptJson()->timeout($this->timeout())->withoutRedirecting();
    }
}
