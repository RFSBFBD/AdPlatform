<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\PhoneVerification;
use App\Services\Auth\VerificationCodeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/**
 * Public WhatsApp code endpoints (a signup has no session yet) and the
 * signed-in email code endpoints used after a Google sign-up.
 */
class VerificationController extends Controller
{
    public function __construct(private readonly VerificationCodeService $codes) {}

    public function sendWhatsapp(Request $request): JsonResponse
    {
        $data = $request->validate(['whatsapp' => ['required', 'string', 'max:32']]);
        $phone = VerificationCodeService::normalizePhone($data['whatsapp']);
        if ($phone === null) {
            return $this->fail('INVALID_PHONE', 'Enter the WhatsApp number with its country code, for example +201055370118.', 422);
        }

        return $this->sendCode(PhoneVerification::CHANNEL_WHATSAPP, $phone, $request);
    }

    public function verifyWhatsapp(Request $request): JsonResponse
    {
        $data = $request->validate([
            'whatsapp' => ['required', 'string', 'max:32'],
            'code' => ['required', 'string', 'max:12'],
        ]);
        $phone = VerificationCodeService::normalizePhone($data['whatsapp']);
        if ($phone === null) {
            return $this->fail('INVALID_PHONE', 'Enter the WhatsApp number with its country code, for example +201055370118.', 422);
        }

        try {
            $result = $this->codes->verify(PhoneVerification::CHANNEL_WHATSAPP, $phone, $data['code']);
        } catch (ValidationException $e) {
            return $this->fail('CODE_NOT_ACCEPTED', (string) ($e->errors()['code'][0] ?? $e->getMessage()), 422);
        }

        return response()->json(['success' => true, 'data' => $result]);
    }

    public function sendEmail(Request $request): JsonResponse
    {
        $email = (string) $request->user()->email;

        return $this->sendCode(PhoneVerification::CHANNEL_EMAIL, $email, $request);
    }

    public function verifyEmail(Request $request): JsonResponse
    {
        $data = $request->validate(['code' => ['required', 'string', 'max:12']]);
        $user = $request->user();
        $email = (string) $user->email;

        try {
            $result = $this->codes->verify(PhoneVerification::CHANNEL_EMAIL, $email, $data['code']);
        } catch (ValidationException $e) {
            return $this->fail('CODE_NOT_ACCEPTED', (string) ($e->errors()['code'][0] ?? $e->getMessage()), 422);
        }

        if (! $this->codes->consume(PhoneVerification::CHANNEL_EMAIL, $email, $result['verification_token'])) {
            return $this->fail('CODE_NOT_ACCEPTED', 'That code can no longer be used. Ask for a new one.', 422);
        }

        if ($user->email_verified_at === null) {
            $user->forceFill(['email_verified_at' => now()])->save();
        }

        return response()->json([
            'success' => true,
            'data' => ['email_verified' => true],
            'message' => 'Email verified.',
        ]);
    }

    private function sendCode(string $channel, string $destination, Request $request): JsonResponse
    {
        try {
            $result = $this->codes->send($channel, $destination, VerificationCodeService::PURPOSE_SIGNUP, $request->ip());
        } catch (ValidationException $e) {
            $message = (string) (collect($e->errors())->flatten()->first() ?? $e->getMessage());

            return $this->fail('CODE_NOT_SENT', $message, 422);
        }

        if (($result['delivery'] ?? '') === PhoneVerification::STATUS_FAILED) {
            return $this->fail('DELIVERY_FAILED', (string) ($result['error'] ?? 'The code could not be sent.'), 502);
        }

        return response()->json(['success' => true, 'data' => $result]);
    }

    private function fail(string $code, string $message, int $status): JsonResponse
    {
        return response()->json(['success' => false, 'error' => ['code' => $code, 'message' => $message]], $status);
    }
}
