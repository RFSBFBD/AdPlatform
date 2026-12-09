<?php

namespace App\Services\Billing;

use App\Exceptions\BillingGatewayException;
use App\Services\Billing\Contracts\PaymentGateway;
use App\Services\Billing\Gateways\FawryGateway;
use App\Services\Billing\Gateways\NullGateway;
use App\Services\Billing\Gateways\PaymobGateway;
use App\Services\Billing\Gateways\StripeGateway;

/**
 * Resolves the configured gateway. Choosing a provider is one env value, and the choice belongs to
 * the product owner, not to this code.
 */
class BillingGatewayManager
{
    private const GATEWAYS = [
        'none' => NullGateway::class,
        'paymob' => PaymobGateway::class,
        'fawry' => FawryGateway::class,
        'stripe' => StripeGateway::class,
    ];

    public function gateway(?string $driver = null): PaymentGateway
    {
        $driver = strtolower($driver ?? (string) config('billing.gateway', 'none'));

        if (! is_array(config('billing.gateways.'.$driver))) {
            throw BillingGatewayException::notConfigured($driver);
        }

        $class = self::GATEWAYS[$driver] ?? null;

        return $class === null ? new NullGateway : app($class);
    }

    /** @return array<int, array{key: string, label: string, selected: bool, configured: bool, capabilities: array}> */
    public function catalogue(): array
    {
        $selected = strtolower((string) config('billing.gateway', 'none'));
        $out = [];

        foreach (array_keys((array) config('billing.gateways', [])) as $key) {
            $gateway = $this->gateway($key);
            $out[] = [
                'key' => $key,
                'label' => (string) config('billing.gateways.'.$key.'.label', $key),
                'selected' => $key === $selected,
                'configured' => $gateway->isConfigured(),
                'capabilities' => $gateway->capabilities(),
            ];
        }

        return $out;
    }
}
