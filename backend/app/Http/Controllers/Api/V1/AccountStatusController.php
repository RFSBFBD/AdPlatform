<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AgencySubscription;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Status of the signed-in account, reachable while it is still pending so the
 * waiting page can tell the owner where his request stands.
 */
class AccountStatusController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        $subscription = AgencySubscription::where('user_id', $user->id)->latest('id')->first();

        return response()->json([
            'success' => true,
            'data' => [
                'name' => $user->name,
                'email' => $user->email,
                'status' => $user->status,
                'plan' => $subscription?->plan,
                'plan_status' => $subscription?->status,
                'whatsapp' => $subscription?->whatsapp,
                'phone_verified' => $subscription?->phone_verified_at !== null,
                'email_verified' => $user->email_verified_at !== null,
                'current_period_end' => $subscription?->current_period_end?->toIso8601String(),
                'trial_ends_at' => $subscription?->trial_ends_at?->toIso8601String(),
                'trial_used' => (bool) ($subscription?->trial_used ?? false),
                'trial_days' => max(1, (int) config('platform.trial_days', 3)),
                // Pending, or a trial that ran out: the page asks which plan to buy.
                'can_request_plan' => $subscription !== null && in_array($subscription->status, ['pending', 'expired'], true),
            ],
        ]);
    }
}
