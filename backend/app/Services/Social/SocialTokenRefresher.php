<?php

namespace App\Services\Social;

use App\Exceptions\SocialOAuthException;
use App\Models\SocialAccount;

/**
 * Keeps a connected account's access token usable. X's organic token lasts two hours, so a publish
 * that ran without this would fail on an expiry the refresh token could have covered.
 *
 * A refresh that cannot happen (no refresh token, no client id, provider refusal) marks the account
 * expired. That is the state the accounts screen shows as "needs reconnecting", and it is honest:
 * the token will not work.
 */
class SocialTokenRefresher
{
    /** Renewed this long before the expiry, so a request never races the clock. */
    public const REFRESH_WINDOW_SECONDS = 120;

    public function __construct(private SocialOAuthService $oauth)
    {
    }

    public function isStale(SocialAccount $account): bool
    {
        return $account->token_expires_at !== null
            && $account->token_expires_at->lessThanOrEqualTo(now()->addSeconds(self::REFRESH_WINDOW_SECONDS));
    }

    public function ensureFresh(SocialAccount $account): SocialAccount
    {
        if (! $this->isStale($account)) {
            return $account;
        }

        if (blank($account->refresh_token) || ! $this->oauth->isReady($account->provider)) {
            $this->markExpired($account);

            return $account;
        }

        try {
            return $this->oauth->refresh($account);
        } catch (SocialOAuthException) {
            $this->markExpired($account);

            return $account;
        }
    }

    private function markExpired(SocialAccount $account): void
    {
        if ($account->status !== SocialAccount::STATUS_EXPIRED) {
            $account->forceFill(['status' => SocialAccount::STATUS_EXPIRED])->save();
        }
    }
}
