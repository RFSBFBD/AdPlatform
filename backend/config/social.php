<?php

/*
 * Organic social publishing: which providers the platform can publish to, what each one can do,
 * and the two switches that keep a person in the loop.
 *
 * allow_autopublish stays false unless the deployment explicitly turns it on: by default the AI
 * may only suggest, and a person approves a post before it goes out.
 *
 * allow_unverified_connectors stays false too. A connector that has not been exercised against
 * the provider's live API refuses to run instead of sending a request nobody has checked.
 */
return [
    'providers' => [
        'meta' => [
            'label' => 'Meta (Facebook Pages + Instagram)',
            'driver' => env('SOCIAL_META_DRIVER', 'meta'),
            'required_credentials' => ['access_token'],
            'capabilities' => ['publish' => true, 'metrics' => true, 'media' => ['image', 'video', 'carousel'], 'notes' => 'Page feed posts and Instagram container publishing.'],
            'docs' => 'https://developers.facebook.com/docs/pages-api/posts',
        ],
        'tiktok' => [
            'label' => 'TikTok',
            'driver' => env('SOCIAL_TIKTOK_DRIVER', 'tiktok'),
            'required_credentials' => ['access_token'],
            'capabilities' => ['publish' => true, 'metrics' => true, 'media' => ['video', 'photo'], 'notes' => 'Content Posting API: video or photo carousel.'],
            'docs' => 'https://developers.tiktok.com/doc/content-posting-api-get-started',
        ],
        'snapchat' => [
            'label' => 'Snapchat',
            'driver' => env('SOCIAL_SNAPCHAT_DRIVER', 'snapchat'),
            'required_credentials' => ['access_token'],
            'capabilities' => ['publish' => true, 'metrics' => false, 'media' => ['image', 'video'], 'notes' => 'Public profile content only; no organic metrics endpoint is wired.'],
            'docs' => 'https://developers.snap.com/api/marketing-api/Ads-API/creative',
        ],
        'x' => [
            'label' => 'X',
            'driver' => env('SOCIAL_X_DRIVER', 'x'),
            'required_credentials' => ['access_token'],
            'capabilities' => ['publish' => true, 'metrics' => true, 'media' => ['image', 'video'], 'notes' => 'Posts API v2 with user-context OAuth.'],
            'docs' => 'https://docs.x.com/x-api/posts/creation-of-a-post',
        ],
        'linkedin' => [
            'label' => 'LinkedIn',
            'driver' => env('SOCIAL_LINKEDIN_DRIVER', 'linkedin'),
            'required_credentials' => ['access_token'],
            'capabilities' => ['publish' => true, 'metrics' => false, 'media' => ['image', 'video'], 'notes' => 'Organization share via the Posts API; needs an approved app and admin scope.'],
            'docs' => 'https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api',
        ],
    ],

    // One secret per provider. Empty means the webhook for that provider is refused, not trusted.
    'webhook_secrets' => [
        'meta' => env('SOCIAL_META_WEBHOOK_SECRET', ''),
        'tiktok' => env('SOCIAL_TIKTOK_WEBHOOK_SECRET', ''),
        'x' => env('SOCIAL_X_WEBHOOK_SECRET', ''),
        'linkedin' => env('SOCIAL_LINKEDIN_WEBHOOK_SECRET', ''),
        'snapchat' => env('SOCIAL_SNAPCHAT_WEBHOOK_SECRET', ''),
    ],

    // Sending a comment reply is a separate switch from publishing. Off means the reply is written,
    // reviewed and stored, and nothing goes to the provider.
    'allow_sending_replies' => filter_var(env('SOCIAL_ALLOW_SEND_REPLIES', false), FILTER_VALIDATE_BOOLEAN),

    'allow_autopublish' => filter_var(env('SOCIAL_ALLOW_AUTOPUBLISH', false), FILTER_VALIDATE_BOOLEAN),

    'allow_unverified_connectors' => filter_var(env('SOCIAL_ALLOW_UNVERIFIED_CONNECTORS', false), FILTER_VALIDATE_BOOLEAN),

    /*
     * The connect flow per provider: where the person signs in, where the code is exchanged, and
     * which scopes are asked for. The client id and secret come from the deployment's environment;
     * a provider with no client id refuses to start a flow instead of opening one that cannot finish.
     * Nothing here is a placeholder credential.
     */
    'oauth' => [
        'x' => [
            'authorize_url' => 'https://x.com/i/oauth2/authorize',
            'token_url' => 'https://api.x.com/2/oauth2/token',
            'client_id' => env('SOCIAL_X_CLIENT_ID'),
            'client_secret' => env('SOCIAL_X_CLIENT_SECRET'),
            'scopes' => ['tweet.read', 'tweet.write', 'users.read', 'offline.access'],
            'pkce' => true,
            'client_auth' => 'basic',
            'profile' => [
                'url' => 'https://api.x.com/2/users/me',
                'id' => 'data.id',
                'name' => 'data.name',
                'handle' => 'data.username',
            ],
        ],
    ],

    'max_body_length' => [
        'x' => 280,
        'default' => 2200,
    ],
];
