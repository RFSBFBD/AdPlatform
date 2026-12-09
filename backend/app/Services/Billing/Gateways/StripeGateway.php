<?php

namespace App\Services\Billing\Gateways;

/** Stripe: international cards. Scaffolded; the API calls are not written yet. */
class StripeGateway extends ScaffoldedGateway
{
    public function name(): string
    {
        return 'stripe';
    }
}
