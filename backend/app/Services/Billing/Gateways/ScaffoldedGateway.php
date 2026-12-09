<?php

namespace App\Services\Billing\Gateways;

use App\Exceptions\BillingGatewayException;
use App\Services\Billing\Contracts\PaymentGateway;
use Illuminate\Http\Request;

/**
 * A gateway whose wiring exists but whose API calls have not been written and verified yet.
 * It reports honestly: configured only when its credentials are present, and it refuses to start
 * a checkout instead of inventing an endpoint nobody has tested.
 */
abstract class ScaffoldedGateway implements PaymentGateway
{
    public function isConfigured(): bool
    {
        $driver = (string) config('billing.gateway');

        if ($driver !== $this->name()) {
            return false;
        }

        foreach ($this->requiredEnv() as $key) {
            if (blank(env($key))) {
                return false;
            }
        }

        return true;
    }

    public function capabilities(): array
    {
        return (array) config('billing.gateways.'.$this->name().'.capabilities', []);
    }

    public function createCheckout(array $payload): array
    {
        if (! $this->isConfigured()) {
            throw BillingGatewayException::notConfigured($this->name());
        }

        throw BillingGatewayException::notImplemented($this->name());
    }

    public function verifyWebhook(Request $request): array
    {
        if (! $this->isConfigured()) {
            throw BillingGatewayException::notConfigured($this->name());
        }

        throw BillingGatewayException::notImplemented($this->name());
    }

    /** @return string[] */
    protected function requiredEnv(): array
    {
        return (array) config('billing.gateways.'.$this->name().'.required_env', []);
    }
}
