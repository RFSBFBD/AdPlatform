<?php

namespace App\Services\Billing\Gateways;

/** Paymob: card and wallet payments in Egypt. Scaffolded; the API calls are not written yet. */
class PaymobGateway extends ScaffoldedGateway
{
    public function name(): string
    {
        return 'paymob';
    }
}
