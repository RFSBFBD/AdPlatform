<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
        'client_secret' => env('GOOGLE_CLIENT_SECRET'),
        'redirect' => env('GOOGLE_REDIRECT_URI', env('APP_URL') . '/api/v1/auth/google/callback'),
        'frontend_url' => env('FRONTEND_URL', env('APP_URL')),
    ],

    /*
    | Firebase Auth is the mailer for verification and password-reset messages.
    | Laravel stays the source of truth for sessions and passwords; Firebase only
    | owns delivery, so its emails come from a domain Google already signs for
    | and do not depend on our own sending domain or SMTP ports.
    */
    'firebase' => [
        // laravel = send with the app's own mailer; firebase = let Firebase deliver
        // verification and reset messages. Flip back by changing one env value.
        'driver' => env('AUTH_MAIL_DRIVER', 'laravel'),
        'api_key' => env('FIREBASE_WEB_API_KEY'),
        'base_url' => env('FIREBASE_BASE_URL', 'https://identitytoolkit.googleapis.com/v1'),
        'continue_url' => env('FIREBASE_CONTINUE_URL', rtrim((string) env('FRONTEND_URL', ''), '/').'/reset-password'),
        // Where the emailed verification link lands. It has to be a page on the
        // product site: the link is opened in a browser, and the API host only
        // answers JSON, so a link pointing there cannot finish the flow.
        'verify_continue_url' => env('FIREBASE_VERIFY_CONTINUE_URL', rtrim((string) env('FRONTEND_URL', ''), '/').'/verify-email'),
        'timeout' => (int) env('FIREBASE_TIMEOUT', 15),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
