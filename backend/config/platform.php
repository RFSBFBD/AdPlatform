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

    'trial_days' => (int) env('PLATFORM_TRIAL_DAYS', 3),

    // The sign-up code may travel back in the API response so a local run can finish the flow
    // without a mail transport. Off unless explicitly turned on, and never on production.
    'show_test_verification_code' => filter_var(env('PLATFORM_SHOW_TEST_VERIFICATION_CODE', false), FILTER_VALIDATE_BOOLEAN),

    // Plan limits are enforced on the server. null means unlimited.
    // price_egp is the monthly price; yearly billing charges annual_months x monthly (10 months, get 12).
    // seats: the product has one login per agency today, so seats are NOT enforced and are shown as "soon".
    // hide_powered_by: only these plans may hide the "Powered by Qarrarat" line on client pages. Every other plan always shows it.
    'annual_months' => 10,
    'extra_workspace_price_egp' => 150,
    'plans' => [
        'trial'      => ['label' => 'Trial',      'price_egp' => 0,    'workspaces' => 1,    'seats' => 1,    'platforms' => 2,    'ai_credits' => 20,   'max_ad_accounts' => 5],
        'starter'    => ['label' => 'Starter',    'price_egp' => 900,  'workspaces' => 3,    'seats' => 2,    'platforms' => 3,    'ai_credits' => 100,  'max_ad_accounts' => 10],
        'growth'     => ['label' => 'Growth',     'price_egp' => 1500, 'workspaces' => 5,    'seats' => 3,    'platforms' => 5,    'ai_credits' => 250,  'max_ad_accounts' => 30],
        'agency'     => ['label' => 'Agency',     'price_egp' => 2500, 'workspaces' => 10,   'seats' => 5,    'platforms' => 5,    'ai_credits' => 500,  'max_ad_accounts' => null, 'hide_powered_by' => true],
        'pro'        => ['label' => 'Pro',        'price_egp' => 5500, 'workspaces' => 30,   'seats' => 15,   'platforms' => 5,    'ai_credits' => 1500, 'max_ad_accounts' => 60, 'hide_powered_by' => true],
        'enterprise' => ['label' => 'Enterprise', 'price_egp' => null, 'workspaces' => null, 'seats' => null, 'platforms' => 5,    'ai_credits' => 5000, 'max_ad_accounts' => null, 'hide_powered_by' => true],
    ],

    // Credits charged per AI call, by action. Unlisted actions cost 'default'. The platform owner is exempt.
    'ai_credit_costs' => ['default' => 1],

    // pending: self-signup waiting for owner activation. expired: period ended, owner renews by hand.
    'statuses' => ['trial', 'active', 'past_due', 'canceled', 'pending', 'expired'],
];
