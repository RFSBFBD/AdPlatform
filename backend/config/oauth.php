<?php

/*
 * Exact redirect URIs the server will hand to OAuth providers. They must also be registered with each
 * provider. Comma-separated env, e.g. OAUTH_ALLOWED_REDIRECT_URIS=https://app.example.com/accounts
 * Empty (default) = all redirects refused.
 */
return [
    // Where the backend sends the browser after the provider hands back the code.
    'frontend_url' => env('FRONTEND_URL', env('APP_URL')),

    'allowed_redirect_uris' => array_values(array_filter(array_map('trim', explode(',', (string) env('OAUTH_ALLOWED_REDIRECT_URIS', ''))))),
];
