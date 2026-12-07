<?php

namespace App\Services\Auth;

use RuntimeException;

/**
 * A Firebase Auth call failed. The message carries Firebase's own error code
 * (EMAIL_NOT_FOUND, INVALID_OOB_CODE, …) so callers can answer the user
 * without leaking the raw provider payload.
 */
class FirebaseAuthException extends RuntimeException
{
    public function __construct(string $message, private readonly string $firebaseCode = '')
    {
        parent::__construct($message);
    }

    public function firebaseCode(): string
    {
        return $this->firebaseCode;
    }
}
