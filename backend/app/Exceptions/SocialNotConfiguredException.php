<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * The tenant has not connected this provider yet, or the connector itself has not been verified
 * against the live API. The message names what is missing and never contains a token.
 */
class SocialNotConfiguredException extends RuntimeException
{
    public static function missingAccount(string $provider): self
    {
        return new self("No {$provider} account is connected for this workspace.");
    }

    public static function missingCredentials(string $provider, array $keys): self
    {
        return new self("The {$provider} connector is missing its credentials: ".implode(', ', $keys).'.');
    }

    public static function expired(string $provider): self
    {
        return new self("The {$provider} account has to be connected again: its token expired and could not be refreshed.");
    }

    public static function unverified(string $provider): self
    {
        return new self("The {$provider} connector has not been verified against the live API yet, so it refuses to publish. Set SOCIAL_ALLOW_UNVERIFIED_CONNECTORS=true only after a real publish has been checked.");
    }
}
