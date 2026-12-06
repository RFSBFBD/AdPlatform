<?php

/**
 * The platform owner's assistant (the chat inside the admin console).
 *
 * One switch point for the model provider: set ASSISTANT_PROVIDER and
 * ASSISTANT_API_KEY in the environment and every assistant call uses them.
 * With no key in the environment the assistant falls back to the provider the
 * owner already saved in AI Center, so no key is ever written in code or in
 * the repository.
 */
return [
    // openai | anthropic | gemini | custom (any OpenAI-compatible endpoint)
    'provider' => env('ASSISTANT_PROVIDER', ''),
    // The exact model id of that provider's current catalog; empty falls back to the gateway default.
    'model' => env('ASSISTANT_MODEL', ''),
    'api_key' => env('ASSISTANT_API_KEY', ''),
    'base_url' => env('ASSISTANT_BASE_URL', ''),

    // How many tool round-trips one question may take before the assistant answers with what it has.
    'max_rounds' => (int) env('ASSISTANT_MAX_ROUNDS', 5),
    // How many earlier messages are replayed to the model as conversation context.
    'history_messages' => (int) env('ASSISTANT_HISTORY_MESSAGES', 12),
    'max_message_chars' => (int) env('ASSISTANT_MAX_MESSAGE_CHARS', 2000),
    'timeout_seconds' => (int) env('ASSISTANT_TIMEOUT_SECONDS', 45),
    // A tool result is cut at this size before it goes to the model, so one huge list cannot blow the prompt.
    'tool_result_chars' => (int) env('ASSISTANT_TOOL_RESULT_CHARS', 6000),
];
