<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\WhatsappSetting;
use App\Services\Auth\VerificationCodeService;
use App\Services\Auth\WhatsappSender;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * The platform owner picks the verification sender and enters its credentials
 * here, so switching providers never needs a redeploy. Secrets are encrypted
 * and only a masked hint ever comes back.
 */
class WhatsappSettingsController extends Controller
{
    public function show(): JsonResponse
    {
        return response()->json(['success' => true, 'data' => WhatsappSetting::current()->toSafeArray()]);
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'provider' => ['required', Rule::in([WhatsappSetting::PROVIDER_NONE, WhatsappSetting::PROVIDER_META, WhatsappSetting::PROVIDER_TWILIO])],
            'test_mode' => ['required', 'boolean'],
            'meta_phone_number_id' => ['nullable', 'string', 'max:64'],
            'meta_template_name' => ['nullable', 'string', 'max:64'],
            'meta_template_lang' => ['nullable', 'string', 'max:16'],
            'meta_access_token' => ['nullable', 'string', 'max:2000'],
            'twilio_account_sid' => ['nullable', 'string', 'max:64'],
            'twilio_auth_token' => ['nullable', 'string', 'max:2000'],
            'twilio_from' => ['nullable', 'string', 'max:32'],
            'code_ttl_minutes' => ['nullable', 'integer', 'min:5', 'max:30'],
        ]);

        $settings = WhatsappSetting::current();
        $settings->fill([
            'provider' => $data['provider'],
            'test_mode' => (bool) $data['test_mode'],
            'meta_phone_number_id' => $data['meta_phone_number_id'] ?? null,
            'meta_template_name' => $data['meta_template_name'] ?? null,
            'meta_template_lang' => $data['meta_template_lang'] ?? null,
            'twilio_account_sid' => $data['twilio_account_sid'] ?? null,
            'twilio_from' => $data['twilio_from'] ?? null,
            'code_ttl_minutes' => $data['code_ttl_minutes'] ?? 10,
        ]);

        // An empty field means "keep the saved secret": the panel never shows it back.
        if (! empty($data['meta_access_token'])) {
            $settings->meta_access_token = $data['meta_access_token'];
        }
        if (! empty($data['twilio_auth_token'])) {
            $settings->twilio_auth_token = $data['twilio_auth_token'];
        }
        $settings->save();

        AuditLog::log('platform.whatsapp_settings.updated', $request->user()->id, 'User', (string) $request->user()->id, [
            'provider' => $settings->provider,
            'test_mode' => (bool) $settings->test_mode,
        ]);

        return response()->json(['success' => true, 'data' => $settings->toSafeArray(), 'message' => 'Verification sender settings saved.']);
    }

    public function test(Request $request, WhatsappSender $sender): JsonResponse
    {
        $data = $request->validate(['whatsapp' => ['required', 'string', 'max:32']]);
        $phone = VerificationCodeService::normalizePhone($data['whatsapp']);
        if ($phone === null) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'INVALID_PHONE', 'message' => 'Enter the WhatsApp number with its country code, for example +201055370118.'],
            ], 422);
        }

        $settings = WhatsappSetting::current();
        $result = $sender->send($phone, (string) random_int(100000, 999999), (int) ($settings->code_ttl_minutes ?: 10));

        $message = match ($result['status']) {
            'sent' => 'The provider accepted a test message.',
            'test' => 'Test mode is on: nothing was sent, and the code below is what the signup screen would show.',
            'manual' => 'No provider is configured, so the code was filed in your admin inbox.',
            default => (string) ($result['error'] ?? 'The provider refused the test message.'),
        };

        return response()->json([
            'success' => $result['status'] !== 'failed',
            'data' => ['delivery' => $result['status'], 'provider' => $result['provider'] ?? null, 'test_code' => $result['test_code'] ?? null],
            'message' => $message,
        ], $result['status'] === 'failed' ? 502 : 200);
    }
}
