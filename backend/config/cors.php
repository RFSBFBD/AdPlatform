<?php

/**
 * Who may call the API from a browser.
 *
 * Before this file existed the framework default applied: every origin. That is not a
 * credential leak on its own (the API authenticates with a bearer token, not a cookie,
 * and supports_credentials stays false), but it let any site drive a signed-in user's
 * browser against this API and read the answers.
 *
 * The two Cloudflare Pages bases are matched as suffixes so branch-preview aliases such
 * as fix-demo-polish-20261206.qarrarat.pages.dev work without listing each one. Nothing
 * else is allowed, and there is no bare wildcard.
 */
$local = in_array((string) env('APP_ENV', 'production'), ['local', 'testing'], true);

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],
    'allowed_methods' => ['*'],
    'allowed_origins' => $local ? ['http://localhost:4200', 'http://127.0.0.1:4200'] : [],
    'allowed_origins_patterns' => [
        '#^https://([a-z0-9-]+\.)?qarrarat\.pages\.dev$#i',
        '#^https://([a-z0-9-]+\.)?qarrarat-admin\.pages\.dev$#i',
    ],
    'allowed_headers' => ['*'],
    'exposed_headers' => [],
    'max_age' => 0,
    'supports_credentials' => false,
];
