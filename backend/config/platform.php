<?php

/**
 * Platform owner settings (the SaaS operator, not an agency's own Owner role).
 * Plans carry no prices: billing is not connected. A plan is only a label plus optional limits.
 */
return [
    // Emails allowed into the owner admin panel. Defaults to the bootstrap owner.
    'admin_emails' => array_values(array_filter(array_map(
        'trim',
        explode(',', (string) env('PLATFORM_ADMIN_EMAILS', env('ADMIN_BOOTSTRAP_EMAIL', 'admin@adplatform.local')))
    ))),

    'trial_days' => (int) env('PLATFORM_TRIAL_DAYS', 14),

    // max_ad_accounts: null means unlimited. Edit freely, no code change needed elsewhere.
    'plans' => [
        'trial'   => ['label' => 'Trial',   'max_ad_accounts' => 5],
        'starter' => ['label' => 'Starter', 'max_ad_accounts' => 10],
        'growth'  => ['label' => 'Growth',  'max_ad_accounts' => 30],
        'agency'  => ['label' => 'Agency',  'max_ad_accounts' => null],
    ],

    'statuses' => ['trial', 'active', 'past_due', 'canceled'],
];
