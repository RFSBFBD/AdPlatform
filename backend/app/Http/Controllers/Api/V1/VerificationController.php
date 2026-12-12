<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\VerificationCode;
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

    private function fail(string $code, string $message, int $status): JsonResponse
    {
        return response()->json(['success' => false, 'error' => ['code' => $code, 'message' => $message]], $status);
    }
}
