<?php

/*
 * Transport for the AI providers: where each one lives, what a call looks like, and the model to
 * use when a config row names none. Routing (which provider answers which task) is not decided
 * here; this file only knows how to talk to each provider.
 */
return [
    'timeout_seconds' => (int) env('AI_PROVIDER_TIMEOUT', 30),

    'max_output_tokens' => (int) env('AI_MAX_OUTPUT_TOKENS', 1024),

    'providers' => [
        'openai' => [
            'label' => 'OpenAI',
            'style' => 'openai',
            'base_url' => 'https://api.openai.com/v1',
            'chat_path' => '/chat/completions',
            'default_model' => 'gpt-4o-mini',
        ],
        'anthropic' => [
            'label' => 'Anthropic',
            'style' => 'anthropic',
            'base_url' => 'https://api.anthropic.com/v1',
            'chat_path' => '/messages',
            'default_model' => 'claude-3-5-sonnet-latest',
            'version' => '2023-06-01',
        ],
        'gemini' => [
            'label' => 'Google Gemini',
            'style' => 'gemini',
            'base_url' => 'https://generativelanguage.googleapis.com/v1beta',
            'chat_path' => '/models/{model}:generateContent',
            'default_model' => 'gemini-1.5-flash',
        ],
        'custom' => [
            'label' => 'Any OpenAI-compatible endpoint',
            'style' => 'openai',
            'base_url' => null,
            'chat_path' => '/chat/completions',
            'default_model' => null,
        ],
    ],
];
