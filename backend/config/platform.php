<?php

/**
 * Platform owner settings (the SaaS operator, not an agency's own Owner role).
 * Plans carry no prices: billing is not connected. A plan is only a label plus optional limits.
 */
return [
    // Emails allowed into the owner admin panel. Defaults to the bootstrap owner.
    'admin_emails' => array_values(array_filter(array_map(
        'trim',
        explode(',', (string) (env('PLATFORM_ADMIN_EMAILS') ?: env('ADMIN_BOOTSTRAP_EMAIL', 'admin@adplatform.local')))
    ))),

    // Landing-page analytics are OFF unless explicitly enabled. When off, the ingest endpoint refuses
    // events and the site never shows the consent banner.
    'tracking_enabled' => filter_var(env('PLATFORM_TRACKING_ENABLED', false), FILTER_VALIDATE_BOOLEAN),
    // Events older than this are deleted (daily command, and whenever the owner opens the summary).
    'tracking_retention_days' => max(1, (int) env('PLATFORM_TRACKING_RETENTION_DAYS', 365)),

    'trial_days' => (int) env('PLATFORM_TRIAL_DAYS', 14),

    // max_ad_accounts: null means unlimited. Edit freely, no code change needed elsewhere.
    'plans' => [
        'trial'   => ['label' => 'Trial',   'max_ad_accounts' => 5],
        'starter' => ['label' => 'Starter', 'max_ad_accounts' => 10],
        'growth'  => ['label' => 'Growth',  'max_ad_accounts' => 30],
        'agency'  => ['label' => 'Agency',  'max_ad_accounts' => null],
        'pro'        => ['label' => 'Pro',        'max_ad_accounts' => 60],
        'enterprise' => ['label' => 'Enterprise', 'max_ad_accounts' => null],
    ],

    // pending: self-signup waiting for owner activation. expired: period ended, owner renews by hand.
    'statuses' => ['trial', 'active', 'past_due', 'canceled', 'pending', 'expired'],
];
