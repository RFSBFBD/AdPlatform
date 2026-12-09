<?php

namespace App\Exceptions;

use RuntimeException;

/** A provider call that could not be completed. The message is safe to show; it never carries a key. */
class AiProviderException extends RuntimeException
{
    public function __construct(public readonly string $reason, string $message)
    {
        parent::__construct($message);
    }

    public static function notConfigured(string $provider): self
    {
        return new self('provider_not_configured', "No API key is configured for {$provider}.");
    }

    public static function rejected(string $provider, int $status): self
    {
        // The upstream body is deliberately not echoed: it can repeat request details, keys included.
        return new self('provider_rejected', "{$provider} rejected the request (HTTP {$status}).");
    }

    public static function badResponse(string $provider): self
    {
        return new self('provider_bad_response', "{$provider} answered with something that is not a chat completion.");
    }
}
