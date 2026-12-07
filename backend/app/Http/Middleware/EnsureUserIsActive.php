<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * A suspended or inactive user must lose API access immediately,
 * not only at the next login (Sanctum tokens otherwise stay valid).
 */
class EnsureUserIsActive
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        // The limited status token only reads the waiting page's status. Without this check it
        // would turn into a full session the day the account is activated.
        $token = $user?->currentAccessToken();
        if ($token instanceof \Laravel\Sanctum\PersonalAccessToken && $token->abilities === [User::STATUS_TOKEN_ABILITY]) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'STATUS_TOKEN_ONLY', 'message' => 'This session can only show the account status. Sign in again.'],
            ], 403);
        }

        // A member is locked out when their agency is suspended or pending, not only when their own account is.
        $tenant = $user?->tenant();
        if ($user && (($user->status !== null && $user->status !== 'active') || ($tenant && $tenant->status !== null && $tenant->status !== 'active'))) {
            // A trial that has run out is not a suspension. The first call after the
            // deadline expires the trial and flips the account's status, so every
            // later call would read as ACCOUNT_SUSPENDED and the SPA would lose the
            // code it uses to land on /locked. Keep one code for the whole state.
            $lockedByTrial = $tenant?->subscription;
            if ($lockedByTrial && $lockedByTrial->plan === 'trial' && $lockedByTrial->status === 'expired') {
                return $this->trialExpired();
            }

            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'ACCOUNT_SUSPENDED',
                    'message' => 'Your account is suspended or inactive. Contact the platform owner on WhatsApp to sort it out.',
                    'whatsapp' => 'https://wa.me/201055370118',
                ],
            ], 403);
        }

        // A free trial that has run out locks the account right away, even mid-session.
        if ($user && $user->expireTrialIfPast()) {
            return $this->trialExpired();
        }

        // A subscription that is canceled, overdue or expired is not access.
        $subscription = $user?->tenant()?->subscription;
        if ($user && ! $user->isPlatformAdmin() && $subscription !== null
            && in_array($subscription->status, ['canceled', 'past_due', 'expired'], true)) {
            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'SUBSCRIPTION_INACTIVE',
                    'message' => 'This account has no active plan. To activate it, contact the platform owner on WhatsApp.',
                    'whatsapp' => 'https://wa.me/201055370118',
                ],
            ], 403);
        }

        // An active account whose paid period ended loses access right away.
        if ($user && $user->markSubscriptionExpiredIfPastDue()) {
            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'SUBSCRIPTION_EXPIRED',
                    'message' => 'Your subscription period has ended. Contact the platform owner on WhatsApp to renew and unlock the account.',
                    'whatsapp' => 'https://wa.me/201055370118',
                ],
            ], 403);
        }

        return $next($request);
    }

    private function trialExpired(): Response
    {
        return response()->json([
            'success' => false,
            'error' => [
                'code' => 'TRIAL_EXPIRED',
                'message' => 'Your 3-day free trial has ended. To activate the account on a paid plan, contact the platform owner on WhatsApp.',
                'whatsapp' => 'https://wa.me/201055370118',
            ],
        ], 403);
    }
}
