<?php

namespace App\Services\Billing;

use App\Models\AgencySubscription;
use App\Models\TrialClaim;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Puts an account on the free trial. Used when the owner grants it by hand to a
 * sign-up the automatic rules refused.
 */
class TrialGrant
{
    public static function to(User $user, ?TrialClaim $claim = null): AgencySubscription
    {
        $days = max(1, (int) config('platform.trial_days', 3));

        return DB::transaction(function () use ($user, $claim, $days) {
            $sub = AgencySubscription::where('user_id', $user->id)->latest('id')->first()
                ?? new AgencySubscription(['user_id' => $user->id]);

            // A paying customer keeps the plan they paid for: a manual trial grant
            // only fills an empty or non-paying account.
            if ($sub->exists && $sub->status === 'active' && $sub->plan !== 'trial') {
                return $sub;
            }

            $sub->plan = 'trial';
            $sub->status = 'trial';
            $sub->trial_ends_at = now()->addDays($days);
            $sub->trial_used = true;
            $sub->notes = trim((string) $sub->notes . "\nTrial granted by the platform owner on " . now()->toDateTimeString());
            $sub->save();

            $user->status = 'active';
            $user->save();
            $user->revokeStatusTokens();

            if ($claim !== null) {
                $claim->outcome = TrialClaim::OUTCOME_GRANTED;
                $claim->granted_manually = true;
                $claim->save();
            }

            return $sub;
        });
    }
}
