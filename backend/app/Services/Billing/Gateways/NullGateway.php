<?php

namespace App\Services\Billing\Gateways;

use App\Exceptions\BillingGatewayException;
use App\Services\Billing\Contracts\PaymentGateway;
use Illuminate\Http\Request;

/** The default: no gateway. Every action refuses, so nothing can look like a payment. */
class NullGateway implements PaymentGateway
{
    public function name(): string
    {
        return 'none';
    }

    public function isConfigured(): bool
    {
        return false;
    }

    public function capabilities(): array
    {
        return ['checkout' => false, 'webhooks' => false, 'refunds' => false];
    }

    public function createCheckout(array $payload): array
    {
        throw BillingGatewayException::notConfigured('none');
    }

    public function verifyWebhook(Request $request): array
    {
        throw BillingGatewayException::notConfigured('none');
    }
}
