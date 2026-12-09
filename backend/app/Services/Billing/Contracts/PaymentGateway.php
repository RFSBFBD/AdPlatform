<?php

namespace App\Services\Billing\Contracts;

use Illuminate\Http\Request;

/**
 * One payment gateway. The billing screens talk to this and never to a provider SDK, so choosing
 * a provider is a config change plus one class.
 */
interface PaymentGateway
{
    public function name(): string;

    /** True only when this gateway is selected and every credential it needs is present. */
    public function isConfigured(): bool;

    public function capabilities(): array;

    /**
     * Start a checkout for one subscription.
     *
     * @return array{checkout_url: string, reference: string}
     *
     * @throws \App\Exceptions\BillingGatewayException
     */
    public function createCheckout(array $payload): array;

    /**
     * Verify a provider callback and return what it says happened. A webhook that cannot be
     * verified must throw: an unverified "paid" is how a subscription is given away for free.
     *
     * @return array{reference: string, status: string, tenant_id: ?int}
     *
     * @throws \App\Exceptions\BillingGatewayException
     */
    public function verifyWebhook(Request $request): array;
}
