<?php

/*
 * Online payment scaffolding. Nothing here charges anyone: the driver is "none" until a gateway is
 * chosen and its keys are set, and every gateway that is not implemented yet refuses to start a
 * checkout instead of pretending it did.
 *
 * The switch exists so the product can ship with subscriptions activated by hand (WhatsApp today)
 * and turn online payment on later without touching the billing screens.
 */
return [
    'enabled' => filter_var(env('BILLING_ONLINE_ENABLED', false), FILTER_VALIDATE_BOOLEAN),

    'gateway' => env('BILLING_GATEWAY', 'none'),

    'currency' => env('BILLING_CURRENCY', 'EGP'),

    'gateways' => [
        'none' => [
            'label' => 'Manual activation',
            'required_env' => [],
            'capabilities' => ['checkout' => false, 'webhooks' => false, 'refunds' => false],
        ],
        'paymob' => [
            'label' => 'Paymob',
            'required_env' => ['PAYMOB_API_KEY', 'PAYMOB_INTEGRATION_ID', 'PAYMOB_HMAC_SECRET'],
            'capabilities' => ['checkout' => true, 'webhooks' => true, 'refunds' => true],
        ],
        'fawry' => [
            'label' => 'Fawry',
            'required_env' => ['FAWRY_MERCHANT_CODE', 'FAWRY_SECURITY_KEY'],
            'capabilities' => ['checkout' => true, 'webhooks' => true, 'refunds' => false],
        ],
        'stripe' => [
            'label' => 'Stripe',
            'required_env' => ['STRIPE_SECRET', 'STRIPE_WEBHOOK_SECRET'],
            'capabilities' => ['checkout' => true, 'webhooks' => true, 'refunds' => true],
        ],
    ],
];
