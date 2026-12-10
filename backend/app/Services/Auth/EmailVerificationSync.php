<?php

namespace App\Services\Auth;

use App\Models\User;
use Illuminate\Support\Facades\Log;

/**
 * Pulls the proven-address flag from Firebase onto the Laravel user.
 *
 * Firebase's own action page consumes the oobCode and then redirects to the
 * continue URL without it, so a verification link never reaches our confirm
 * endpoint and `users.email_verified_at` would stay empty forever. Instead of
 * asking the link to carry the code back, the flag is read from Firebase on the
 * paths a signed-in person already walks: the account status the waiting page
 * polls, and login.
 */
class EmailVerificationSync
{
    public function __construct(
        private readonly FirebaseAuthClient $firebase,
        private readonly VerificationCodeService $codes,
    ) {}

    /**
     * Adopt Firebase's answer when the address is proven.
     *
     * Best effort on purpose: a provider outage leaves the account exactly as it
     * was, and never fails the request that triggered the check.
     */
    public function sync(?User $user): void
    {
        if ($user === null || $user->email_verified_at !== null || trim((string) $user->email) === '') {
            return;
        }

        try {
            if ($this->firebase->emailVerified((string) $user->email) === true) {
                $this->codes->activateAfterVerification($user);
            }
        } catch (\Throwable $e) {
            Log::warning('auth.email_verification_sync_failed', ['reason' => $e->getMessage()]);
        }
    }
}
