<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\BillingGatewayException;
use App\Http\Controllers\Controller;
use App\Models\BillingEvent;
use App\Services\Billing\BillingGatewayManager;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The online-payment switch, exposed so the screens can be built against it before a provider is
 * chosen. With no gateway configured every money action answers with a clear code and takes no
 * money: nothing here can charge anyone by accident.
 */
class BillingGatewayController extends Controller
{
    public function __construct(private readonly BillingGatewayManager $gateways) {}

    /** Which gateway is selected, whether it is usable, and what the options are. */
    public function show(): JsonResponse
    {
        $gateway = $this->gateways->gateway();

        return response()->json([
            'success' => true,
            'data' => [
                'online_enabled' => (bool) config('billing.enabled'),
                'driver' => $gateway->name(),
                'configured' => $gateway->isConfigured(),
                'currency' => (string) config('billing.currency'),
                'gateways' => $this->gateways->catalogue(),
            ],
        ]);
    }

    public function checkout(Request $request): JsonResponse
    {
        $data = $request->validate([
            'plan' => ['required', 'string', 'max:64'],
            'billing_period' => ['nullable', 'in:monthly,yearly'],
            'discount_code' => ['nullable', 'string', 'max:64'],
        ]);

        if (! config('billing.enabled')) {
            return $this->refusal(BillingGatewayException::onlineBillingOff());
        }

        $gateway = $this->gateways->gateway();

        if (! $gateway->isConfigured()) {
            return $this->refusal(BillingGatewayException::notConfigured($gateway->name()));
        }

        try {
            $checkout = $gateway->createCheckout([
                'plan' => $data['plan'],
                'billing_period' => $data['billing_period'] ?? 'monthly',
                'discount_code' => $data['discount_code'] ?? null,
                'currency' => (string) config('billing.currency'),
                'tenant_id' => $request->user()->tenantId(),
            ]);
        } catch (BillingGatewayException $e) {
            return $this->refusal($e);
        }

        return response()->json(['success' => true, 'data' => $checkout]);
    }

    /** Provider callback. Public by design, so it is verified before anything is believed. */
    public function webhook(Request $request, string $driver): JsonResponse
    {
        $gateway = $this->gateways->gateway($driver);

        try {
            $verified = $gateway->verifyWebhook($request);
        } catch (BillingGatewayException $e) {
            BillingEvent::create([
                'driver' => $driver,
                'event_type' => $request->input('type'),
                'reference' => $request->input('reference') ?? $request->input('order_id'),
                'status' => 'rejected',
                'verified' => false,
                'payload' => null,
                'received_at' => now(),
            ]);

            return $this->refusal($e, 400);
        }

        BillingEvent::create([
            'user_id' => $verified['tenant_id'] ?? null,
            'driver' => $driver,
            'event_type' => $request->input('type'),
            'reference' => $verified['reference'] ?? null,
            'status' => $verified['status'] ?? null,
            'verified' => true,
            'payload' => ['status' => $verified['status'] ?? null],
            'received_at' => now(),
        ]);

        return response()->json(['success' => true, 'data' => ['received' => true]]);
    }

    private function refusal(BillingGatewayException $e, int $status = 503): JsonResponse
    {
        return response()->json([
            'success' => false,
            'error' => ['code' => $e->reason, 'message' => $e->getMessage()],
        ], $status);
    }
}
