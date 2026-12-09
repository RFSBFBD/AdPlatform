<?php

namespace App\Services\Ai\Providers;

/** A tenant's own endpoint that speaks the OpenAI API. The base URL always comes from the config row. */
class OpenAiCompatibleProvider extends OpenAiProvider
{
    public function name(): string
    {
        return 'custom';
    }
}
