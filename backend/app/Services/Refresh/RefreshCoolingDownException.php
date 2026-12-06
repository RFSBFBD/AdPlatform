<?php

namespace App\Services\Refresh;

use RuntimeException;

/**
 * Every account in the workspace is still inside the cooldown window.
 *
 * Nothing was pulled, so the caller reports the wait instead of a refresh that
 * did not happen.
 */
class RefreshCoolingDownException extends RuntimeException
{
    public function __construct(
        public readonly int $retryAfterSeconds,
        public readonly int $accounts,
    ) {
        parent::__construct('The accounts were refreshed too recently.');
    }
}
