<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * A connect attempt that cannot finish. Every message is safe to show a person: none of them carries
 * a token, a code, a client secret, or the provider's raw response body.
 */
class SocialOAuthException extends RuntimeException
{
    public function __construct(string $message, private string $reason, private int $httpStatus = 422)
    {
        parent::__construct($message);
    }

    /** Stable machine code, so the client can show its own translated sentence. */
    public function reason(): string
    {
        return $this->reason;
    }

    public function httpStatus(): int
    {
        return $this->httpStatus;
    }

    public static function unknownProvider(string $provider): self
    {
        return new self("There is no connect flow for {$provider}.", 'unknown_provider', 404);
    }

    public static function notConfigured(string $provider): self
    {
        return new self(
            "The {$provider} connect flow is not configured on this deployment: its client id and secret are missing.",
            'provider_not_configured',
            409
        );
    }

    public static function redirectNotAllowed(string $uri): self
    {
        return new self(
            "The return address {$uri} is not on the allowed list, so the sign-in was not started.",
            'redirect_not_allowed',
            422
        );
    }

    public static function invalidState(string $detail = 'The sign-in return did not match a sign-in this workspace started, or it was already used.'): self
    {
        return new self($detail, 'invalid_state', 400);
    }

    public static function providerRejected(string $provider, int $status, string $detail = ''): self
    {
        $suffix = $detail !== '' ? ' ('.$detail.')' : '';

        return new self(
            "{$provider} refused the request (HTTP {$status}){$suffix}.",
            'provider_rejected',
            502
        );
    }

    public static function refreshUnavailable(string $provider): self
    {
        return new self(
            "The {$provider} account has no refresh token, so the connection has to be made again.",
            'refresh_unavailable',
            409
        );
    }
}
