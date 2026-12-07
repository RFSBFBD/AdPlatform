<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Daily send budget
    |--------------------------------------------------------------------------
    |
    | A single abused endpoint can burn a mail provider's free quota in minutes
    | and take verification codes and password resets down with it. Every send
    | is counted against this daily budget, and the transport refuses to send
    | once it is spent. Set it below the provider's own limit so the guard stops
    | first, on our terms, instead of the provider answering 429.
    |
    */

    'daily_limit' => (int) env('MAIL_DAILY_LIMIT', 400),

    /*
    | Fraction of the budget at which the platform admins are alerted once.
    */
    'warn_at' => (float) env('MAIL_QUOTA_WARN_AT', 0.8),

    /*
    | Addresses that keep receiving mail after the budget is spent (platform
    | admins), so a recovery email is still possible.
    */
    'bypass_emails' => array_values(array_filter(array_map(
        'trim',
        explode(',', (string) env('PLATFORM_ADMIN_EMAILS', ''))
    ))),

    /*
    |--------------------------------------------------------------------------
    | Captcha (Cloudflare Turnstile)
    |--------------------------------------------------------------------------
    |
    | Turnstile is free and runs on the Cloudflare account the site already
    | uses. With no secret configured the check is skipped, so local and test
    | environments keep working.
    |
    */

    'captcha' => [
        'secret' => env('TURNSTILE_SECRET_KEY'),
        'verify_url' => 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
        'timeout' => (int) env('TURNSTILE_TIMEOUT', 5),
        'field' => 'cf-turnstile-response',
    ],

];
