<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AgencySubscription;
use App\Services\Auth\EmailVerificationSync;
use App\Services\Auth\VerificationCodeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Status of the signed-in account, reachable while it is still pending so the
 * waiting page can tell the owner where his request stands.
 */
class AccountStatusController extends Controller
{
    public function __construct(
        private readonly VerificationCodeService $codes,
        private readonly EmailVerificationSync $verification,
    ) {}

    public function show(Request $request): JsonResponse
    {
        try {
            return $this->payload($request);
        } catch (\Throwable $e) {
            // The waiting page must never show a bare server error: report the shape
            // of the failure so it can be fixed, and keep the page readable.
            report($e);

            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'STATUS_UNAVAILABLE',
                    'message' => 'We could not read your account status just now. Try again in a moment.',
                    'debug' => app()->environment('production') ? null : class_basename($e) . ': ' . $e->getMessage(),
                ],
            ], 200);
        }
    }

    private function payload(Request $request): JsonResponse
    {
        $user = $request->user();

        // Firebase's action page keeps the oobCode, so the link never reaches our
        // confirm endpoint. Ask Firebase directly before reporting the flag.
        $this->verification->sync($user);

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
                // Whether a code can actually reach the mailbox, so the waiting page
                // never says "we sent you a code" over a transport that is not set up.
                'email_delivery' => $this->codes->deliveryState(),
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
