<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AgencySubscription;
use App\Models\TrialClaim;
use App\Models\User;
use App\Services\Billing\TrialGrant;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Platform owner view of trial requests: who was refused the free trial, why,
 * and the manual grant for a sign-up the rules got wrong.
 */
class TrialClaimController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $outcome = (string) $request->query('outcome', TrialClaim::OUTCOME_REJECTED);
        $limit = min(200, max(1, (int) $request->query('limit', 100)));

        $query = TrialClaim::query();
        if (in_array($outcome, [TrialClaim::OUTCOME_GRANTED, TrialClaim::OUTCOME_REJECTED], true)) {
            $query->where('outcome', $outcome);
        }

        $rows = $query->latest('id')->limit($limit)->get()->map(function (TrialClaim $claim) {
            $user = $claim->user_id ? User::find($claim->user_id) : null;
            $sub = $claim->user_id ? AgencySubscription::where('user_id', $claim->user_id)->latest('id')->first() : null;

            return [
                'id' => $claim->id,
                'user_id' => $claim->user_id,
                'name' => $user?->name,
                'email' => $claim->email ?? $user?->email,
                'phone' => $claim->phone_e164,
                'email_domain' => $claim->email_domain,
                'website_domain' => $claim->website_domain,
                'ip' => $claim->ip,
                'outcome' => $claim->outcome,
                'reason' => $claim->reason,
                'reason_ar' => $claim->reason ? TrialClaim::reasonLabel($claim->reason, 'ar') : null,
                'reason_en' => $claim->reason ? TrialClaim::reasonLabel($claim->reason, 'en') : null,
                'granted_manually' => $claim->granted_manually,
                'account_status' => $user?->status,
                'plan' => $sub?->plan,
                'plan_status' => $sub?->status,
                'created_at' => $claim->created_at?->toIso8601String(),
            ];
        });

        return response()->json([
            'success' => true,
            'data' => [
                'claims' => $rows,
                'counts' => [
                    'rejected' => TrialClaim::where('outcome', TrialClaim::OUTCOME_REJECTED)->count(),
                    'granted' => TrialClaim::where('outcome', TrialClaim::OUTCOME_GRANTED)->count(),
                ],
                'trial_days' => max(1, (int) config('platform.trial_days', 3)),
            ],
        ]);
    }

    /** Grant the trial by hand to the account behind a refused claim. */
    public function grant(int $id): JsonResponse
    {
        $claim = TrialClaim::find($id);
        if (! $claim) {
            return response()->json(['success' => false, 'error' => ['code' => 'CLAIM_NOT_FOUND', 'message' => 'This trial request does not exist.']], 404);
        }
        if (! $claim->user_id || ! ($user = User::find($claim->user_id))) {
            return response()->json(['success' => false, 'error' => ['code' => 'ACCOUNT_NOT_FOUND', 'message' => 'The account behind this request no longer exists.']], 422);
        }

        $sub = TrialGrant::to($user, $claim);

        return response()->json(['success' => true, 'data' => [
            'user_id' => $user->id,
            'plan' => $sub->plan,
            'plan_status' => $sub->status,
            'trial_ends_at' => $sub->trial_ends_at?->toIso8601String(),
        ]]);
    }

    /** Grant the trial by hand to any agency account, refused or not. */
    public function grantToAgency(int $id): JsonResponse
    {
        $user = User::find($id);
        if (! $user) {
            return response()->json(['success' => false, 'error' => ['code' => 'ACCOUNT_NOT_FOUND', 'message' => 'This account does not exist.']], 404);
        }

        $claim = TrialClaim::where('user_id', $user->id)->latest('id')->first();
        $sub = TrialGrant::to($user, $claim);

        return response()->json(['success' => true, 'data' => [
            'user_id' => $user->id,
            'plan' => $sub->plan,
            'plan_status' => $sub->status,
            'trial_ends_at' => $sub->trial_ends_at?->toIso8601String(),
        ]]);
    }
}
