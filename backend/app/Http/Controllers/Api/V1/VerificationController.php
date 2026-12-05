<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\VerificationCode;
use App\Models\AgencySubscription;
use App\Services\Auth\VerificationCodeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/**
 * The account verification code always goes to the email address. The phone
 * number is checked as a real number for its country at signup instead.
 */
class VerificationController extends Controller
{
    public function __construct(private readonly VerificationCodeService $codes) {}

    public function sendEmail(Request $request): JsonResponse
    {
        $email = (string) $request->user()->email;

        try {
            $result = $this->codes->send($email, VerificationCodeService::PURPOSE_SIGNUP, $request->ip());
        } catch (ValidationException $e) {
            $message = (string) (collect($e->errors())->flatten()->first() ?? $e->getMessage());

            return $this->fail('CODE_NOT_SENT', $message, 422);
        }

        if (($result['delivery'] ?? '') === VerificationCode::STATUS_FAILED) {
            return $this->fail('DELIVERY_FAILED', (string) ($result['error'] ?? 'The code could not be sent.'), 502);
        }

        return response()->json(['success' => true, 'data' => $result]);
    }

    public function verifyEmail(Request $request): JsonResponse
    {
        $data = $request->validate(['code' => ['required', 'string', 'max:12']]);
        $user = $request->user();
        $email = (string) $user->email;

        try {
            $result = $this->codes->verify($email, $data['code']);
        } catch (ValidationException $e) {
            return $this->fail('CODE_NOT_ACCEPTED', (string) ($e->errors()['code'][0] ?? $e->getMessage()), 422);
        }

        if (! $this->codes->consume($email, $result['verification_token'])) {
            return $this->fail('CODE_NOT_ACCEPTED', 'That code can no longer be used. Ask for a new one.', 422);
        }

        if ($user->email_verified_at === null) {
            $user->forceFill(['email_verified_at' => now()])->save();
        }

        // The trial clock starts at the email confirmation, not at sign-up, and the
        // account opens here: until this point it had no confirmed address.
        $subscription = AgencySubscription::where('user_id', $user->id)->latest('id')->first();
        if ($subscription !== null && $subscription->status === 'trial' && $user->status !== 'active') {
            $days = max(1, (int) config('platform.trial_days', 3));
            $subscription->trial_ends_at = now()->addDays($days);
            $subscription->save();
            $user->forceFill(['status' => 'active'])->save();
        }

        return response()->json([
            'success' => true,
            'data' => ['email_verified' => true],
            'message' => 'Email verified.',
        ]);
    }

    private function fail(string $code, string $message, int $status): JsonResponse
    {
        return response()->json(['success' => false, 'error' => ['code' => $code, 'message' => $message]], $status);
    }
}
