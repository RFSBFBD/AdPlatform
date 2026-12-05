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
                'whatsapp_verified' => $subscription?->whatsapp_verified_at !== null,
                'email_verified' => $user->email_verified_at !== null,
                'current_period_end' => $subscription?->current_period_end?->toIso8601String(),
            ],
        ]);
    }
}
