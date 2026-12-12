<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AgencySubscription;
use App\Models\User;
use App\Models\VerificationCode;
use App\Services\Auth\EmailVerificationSync;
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
    public function __construct(
        private readonly VerificationCodeService $codes,
        private readonly EmailVerificationSync $verification,
    ) {}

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
            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'DELIVERY_FAILED',
                    'message' => (string) ($result['error'] ?? 'The code could not be sent.'),
                    // Still tells the screen which shape to offer when the person asks again.
                    'mode' => $result['mode'] ?? 'code',
                ],
            ], 502);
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

        $this->codes->activateAfterVerification($user);

        return response()->json([
            'success' => true,
            'data' => ['email_verified' => true],
            'message' => 'Email verified.',
        ]);
    }

    /**
     * Finishes a sign-up from an emailed link. The token in the link says which
     * account it belongs to, so the page works in a browser that never signed in.
     * Single use: spending it here removes it.
     */
    public function completeEmailLink(Request $request): JsonResponse
    {
        $data = $request->validate(['token' => ['required', 'string', 'min:32', 'max:128']]);

        $user = $this->codes->consumeLinkToken($data['token']);

        if ($user === null) {
            return $this->fail('LINK_EXPIRED', 'This link has expired. Ask for a new one.', 410);
        }

        // Firebase confirmed the address before it redirected here; ask it directly
        // so the flag on the account matches the mailbox, then open the account.
        try {
            $this->verification->sync($user);
        } catch (\Throwable $e) {
            report($e);
        }

        $this->codes->activateAfterVerification($user);
        $user->refresh();

        $subscription = AgencySubscription::where('user_id', $user->id)->latest('id')->first();
        $needsDetails = $subscription?->plan === null || $subscription?->phone_verified_at === null;

        // The link has just proved the mailbox and the token named the account, so this
        // is the one moment the browser can be given a session without a password. The
        // abilities match what a pending account gets at sign-in: status and details only.
        $token = $user->createToken('email-link', ['account-status'])->plainTextToken;

        return response()->json([
            'success' => true,
            'data' => [
                'email' => $user->email,
                'email_verified' => $user->email_verified_at !== null,
                'status' => $user->status,
                'plan' => $subscription?->plan,
                'phone_verified' => $subscription?->phone_verified_at !== null,
                'next' => $needsDetails ? '/complete-profile' : '/pending',
                'token' => $token,
            ],
            'message' => 'Email verified.',
        ]);
    }

    /**
     * Sends a fresh link from a page with no session (an expired link, say). The
     * answer never says whether the address exists.
     */
    public function resendEmailLink(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'email']]);

        $user = User::query()
            ->where('email', mb_strtolower(trim($data['email'])))
            ->whereNull('email_verified_at')
            ->first();

        if ($user !== null) {
            try {
                $this->codes->send((string) $user->email, VerificationCodeService::PURPOSE_SIGNUP, $request->ip());
            } catch (ValidationException $e) {
                // Pace limits are the caller's business only when the address is theirs;
                // from an anonymous page a refusal would confirm the account exists.
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return response()->json([
            'success' => true,
            'message' => 'If that address still needs confirming, a new link is on its way.',
        ]);
    }

    private function fail(string $code, string $message, int $status): JsonResponse
    {
        return response()->json(['success' => false, 'error' => ['code' => $code, 'message' => $message]], $status);
    }
}
