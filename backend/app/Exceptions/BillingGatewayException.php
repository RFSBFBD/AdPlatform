<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * A billing action that cannot be completed right now. The reason is a stable code the API returns
 * as-is, and the message is written for a person, never for a log.
 */
class BillingGatewayException extends RuntimeException
{
    public function __construct(public readonly string $reason, string $message)
    {
        parent::__construct($message);
    }

    public static function notConfigured(string $driver): self
    {
        return new self('billing_gateway_not_configured', "No payment gateway is configured (driver: {$driver}). Subscriptions are activated by hand until one is.");
    }

    public static function notImplemented(string $driver): self
    {
        return new self('billing_gateway_not_implemented', "The {$driver} gateway is scaffolded but its API calls are not implemented yet, so no checkout was created.");
    }

    public static function onlineBillingOff(): self
    {
        return new self('billing_online_disabled', 'Online payment is switched off for this deployment. Subscriptions are activated by hand.');
    }

    public static function invalidWebhook(string $driver, string $why): self
    {
        return new self('billing_webhook_rejected', "The {$driver} webhook was rejected: {$why}");
    }
}
