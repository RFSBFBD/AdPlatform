<?php

namespace App\Services\Auth;

use App\Models\AdminInboxItem;
use App\Models\WhatsappSetting;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Delivers a verification code to a WhatsApp number through whichever sender
 * the platform owner selected in the admin panel.
 *
 * Four outcomes, all reported back to the caller:
 *  - test   : test mode is on; nothing leaves the server and the code is shown on screen
 *  - manual : no provider configured; the code lands in the owner's admin inbox so he can forward it
 *  - sent   : the provider accepted the message
 *  - failed : the provider refused it (the error is returned, never a credential)
 */
class WhatsappSender
{
    public function send(string $to, string $code, int $ttlMinutes = 10): array
    {
        $settings = WhatsappSetting::current();
        $provider = $settings->provider ?: WhatsappSetting::PROVIDER_NONE;

        if ($settings->test_mode) {
            Log::info('whatsapp.verification.test_mode', ['to' => $to]);

            return ['status' => 'test', 'provider' => $provider, 'test_code' => $code];
        }

        if ($provider === WhatsappSetting::PROVIDER_NONE) {
            AdminInboxItem::create([
                'type' => AdminInboxItem::TYPE_VERIFICATION_CODE,
                'name' => null,
                'email' => null,
                'message' => "WhatsApp verification code for {$to} is {$code}. It expires in {$ttlMinutes} minutes. Send it to the number on WhatsApp to finish the signup.",
                'status' => AdminInboxItem::STATUS_NEW,
            ]);

            return ['status' => 'manual', 'provider' => 'none'];
        }

        if ($provider === WhatsappSetting::PROVIDER_META) {
            return $this->sendWithMeta($settings, $to, $code);
        }

        if ($provider === WhatsappSetting::PROVIDER_TWILIO) {
            return $this->sendWithTwilio($settings, $to, $code, $ttlMinutes);
        }

        return ['status' => 'failed', 'provider' => $provider, 'error' => 'The selected WhatsApp provider is not supported.'];
    }

    /** Meta WhatsApp Cloud API. The template must be an authentication template with one body variable. */
    private function sendWithMeta(WhatsappSetting $settings, string $to, string $code): array
    {
        $token = (string) $settings->meta_access_token;
        $phoneNumberId = (string) $settings->meta_phone_number_id;
        if ($token === '' || $phoneNumberId === '') {
            return ['status' => 'failed', 'provider' => 'meta', 'error' => 'Meta is selected but its access token or phone number ID is missing.'];
        }

        $template = (string) ($settings->meta_template_name ?: 'qarrarat_verification');
        $lang = (string) ($settings->meta_template_lang ?: 'ar');

        $response = Http::withToken($token)
            ->timeout(15)
            ->acceptJson()
            ->post("https://graph.facebook.com/v21.0/{$phoneNumberId}/messages", [
                'messaging_product' => 'whatsapp',
                'recipient_type' => 'individual',
                'to' => ltrim($to, '+'),
                'type' => 'template',
                'template' => [
                    'name' => $template,
                    'language' => ['code' => $lang],
                    'components' => [[
                        'type' => 'body',
                        'parameters' => [['type' => 'text', 'text' => $code]],
                    ]],
                ],
            ]);

        if (! $response->ok()) {
            Log::warning('whatsapp.meta.rejected', ['status' => $response->status(), 'body' => $response->json('error.message')]);

            return ['status' => 'failed', 'provider' => 'meta', 'error' => 'Meta rejected the message (HTTP ' . $response->status() . ').'];
        }

        return ['status' => 'sent', 'provider' => 'meta', 'provider_ref' => (string) ($response->json('messages.0.id') ?? '')];
    }

    /** Twilio WhatsApp sender: a Twilio platform fee on top of Meta's per-message fee. */
    private function sendWithTwilio(WhatsappSetting $settings, string $to, string $code, int $ttlMinutes): array
    {
        $sid = (string) $settings->twilio_account_sid;
        $token = (string) $settings->twilio_auth_token;
        $from = (string) $settings->twilio_from;
        if ($sid === '' || $token === '' || $from === '') {
            return ['status' => 'failed', 'provider' => 'twilio', 'error' => 'Twilio is selected but the account SID, auth token or sender number is missing.'];
        }

        $response = Http::withBasicAuth($sid, $token)
            ->asForm()
            ->timeout(15)
            ->post("https://api.twilio.com/2010-04-01/Accounts/{$sid}/Messages.json", [
                'From' => str_starts_with($from, 'whatsapp:') ? $from : 'whatsapp:' . $from,
                'To' => 'whatsapp:' . $to,
                'Body' => "كود التحقق في قرارات: {$code}. صالح {$ttlMinutes} دقائق. لا تشاركه مع أحد.\nYour Qarrarat verification code is {$code}. It expires in {$ttlMinutes} minutes.",
            ]);

        if (! $response->ok()) {
            Log::warning('whatsapp.twilio.rejected', ['status' => $response->status()]);

            return ['status' => 'failed', 'provider' => 'twilio', 'error' => 'Twilio rejected the message (HTTP ' . $response->status() . ').'];
        }

        return ['status' => 'sent', 'provider' => 'twilio', 'provider_ref' => (string) ($response->json('sid') ?? '')];
    }
}
