<?php

/**
 * Who may call the API from a browser.
 *
 * Until this file existed the framework default applied: every origin was allowed.
 * That is not a credential leak on its own (the API authenticates with a bearer token,
 * not a cookie, and supports_credentials stays false), but it lets any site drive a
 * signed-in user's browser against this API and read the answers.
 *
 * CORS_ALLOWED_ORIGINS is a comma-separated list, for example:
 *   CORS_ALLOWED_ORIGINS=https://qarrarat.pages.dev,https://qarrarat.vercel.app
 * An empty value keeps the previous permissive behaviour, so nothing breaks before the
 * list is set on the environment.
 */
$origins = array_values(array_filter(array_map(
    'trim',
    explode(',', (string) env('CORS_ALLOWED_ORIGINS', ''))
)));

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],
    'allowed_methods' => ['*'],
    'allowed_origins' => $origins === [] ? ['*'] : $origins,
    'allowed_origins_patterns' => [],
    'allowed_headers' => ['*'],
    'exposed_headers' => [],
    'max_age' => 0,
    'supports_credentials' => false,
];
