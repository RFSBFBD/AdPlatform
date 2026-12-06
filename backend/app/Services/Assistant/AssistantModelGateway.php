<?php

namespace App\Services\Assistant;

/**
 * One model call: system prompt plus the running prompt, returning the raw text
 * the model produced. The engine owns the JSON protocol and the tool loop; the
 * gateway only knows how to talk to a provider.
 */
interface AssistantModelGateway
{
    public function complete(string $systemPrompt, string $userPrompt): string;

    public function provider(): string;

    public function model(): ?string;
}
