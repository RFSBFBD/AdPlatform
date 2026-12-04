<?php

namespace App\Exceptions;

use RuntimeException;

/** A plan limit stopped the action. $code is machine readable, e.g. PLAN_LIMIT_WORKSPACES or AI_CREDITS_EXHAUSTED. */
class PlanLimitException extends RuntimeException
{
    public function __construct(public readonly string $limitCode, string $message, public readonly array $details = [])
    {
        parent::__construct($message);
    }
}
