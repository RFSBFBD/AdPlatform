<?php

namespace App\Exceptions;

use RuntimeException;

/** A publish attempt that failed for a reason the caller should surface, with a stable code. */
class SocialPublishException extends RuntimeException
{
    public function __construct(public readonly string $reason, string $message)
    {
        parent::__construct($message);
    }
}
