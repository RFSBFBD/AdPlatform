<?php

namespace App\Services\Auth;

use App\Mail\VerificationCodeMail;
use App\Models\PhoneVerification;
use App\Models\WhatsappSetting;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Issues and checks one-time codes for a phone number (WhatsApp) or an email
 * address, and hands out a short-lived token that proves the code was entered.
 * Signup must present that token, so a phone number cannot be claimed by
 * sending a valid-looking number without ever receiving the code.
 */
class VerificationCodeService
{
    public const PURPOSE_SIGNUP = 'signup';

    private const RESEND_COOLDOWN_SECONDS = 60;
    private const MAX_SENDS_PER_WINDOW = 5;
    private const WINDOW_MINUTES = 60;
    private const MAX_ATTEMPTS = 5;
    private const TOKEN_TTL_MINUTES = 30;

    public function __construct(private readonly WhatsappSender $whatsapp) {}

    /** Normalises a number to E.164 (+ and 8-15 digits). A number without a country code is refused, never guessed. */
    public static function normalizePhone(string $raw): ?string
    {
        $value = preg_replace('/[^0-9+]/', '', trim($raw)) ?? '';
        if (str_starts_with($value, '00')) {
            $value = substr($value, 2);
        }
        $digits = ltrim($value, '+');
        if (! preg_match('/^[1-9][0-9]{7,14}$/', $digits)) {
            return null;
        }

        return '+' . $digits;
    }

    private function normalize(string $channel, string $destination): ?string
    {
        return $channel === PhoneVerification::CHANNEL_WHATSAPP
            ? self::normalizePhone($destination)
            : (filter_var(trim($destination), FILTER_VALIDATE_EMAIL) ? strtolower(trim($destination)) : null);
    }

    /** Sends a fresh code. Returns the delivery outcome; throws when the destination or the pace is not acceptable. */
    public function send(string $channel, string $destination, string $purpose = self::PURPOSE_SIGNUP, ?string $ip = null): array
    {
        $target = $this->normalize($channel, $destination);
        if ($target === null) {
            throw ValidationException::withMessages([
                'destination' => $channel === PhoneVerification::CHANNEL_WHATSAPP
                    ? 'Enter the WhatsApp number with its country code, for example +201055370118.'
                    : 'Enter a valid email address.',
            ]);
        }

        $recent = PhoneVerification::query()
            ->where('channel', $channel)
            ->where('destination', $target)
            ->where('purpose', $purpose)
            ->where('created_at', '>=', now()->subSeconds(self::RESEND_COOLDOWN_SECONDS))
            ->latest('id')
            ->first();

        if ($recent) {
            $wait = max(1, self::RESEND_COOLDOWN_SECONDS - (int) $recent->created_at->diffInSeconds(now()));
            throw ValidationException::withMessages([
                'destination' => "Wait {$wait} seconds before asking for another code.",
            ]);
        }

        $sentRecently = PhoneVerification::query()
            ->where('channel', $channel)
            ->where('destination', $target)
            ->where('purpose', $purpose)
            ->where('created_at', '>=', now()->subMinutes(self::WINDOW_MINUTES))
            ->count();

        if ($sentRecently >= self::MAX_SENDS_PER_WINDOW) {
            throw ValidationException::withMessages([
                'destination' => 'Too many codes were requested for this destination. Try again in an hour.',
            ]);
        }

        $settings = WhatsappSetting::current();
        $ttl = max(5, (int) ($settings->code_ttl_minutes ?: 10));
        $code = (string) random_int(100000, 999999);

        $row = PhoneVerification::create([
            'channel' => $channel,
            'destination' => $target,
            'purpose' => $purpose,
            'code_hash' => Hash::make($code),
            'max_attempts' => self::MAX_ATTEMPTS,
            'expires_at' => now()->addMinutes($ttl),
            'delivery_status' => PhoneVerification::STATUS_PENDING,
            'ip' => $ip,
        ]);

        $delivery = $channel === PhoneVerification::CHANNEL_EMAIL
            ? $this->sendEmail($settings->test_mode, $target, $code, $ttl)
            : $this->whatsapp->send($target, $code, $ttl);

        $row->forceFill([
            'provider' => $delivery['provider'] ?? null,
            'provider_ref' => $delivery['provider_ref'] ?? null,
            'delivery_status' => $delivery['status'] ?? PhoneVerification::STATUS_FAILED,
        ])->save();

        return [
            'channel' => $channel,
            'destination' => $target,
            'delivery' => $delivery['status'],
            'provider' => $delivery['provider'] ?? null,
            'expires_in' => $ttl * 60,
            'resend_in' => self::RESEND_COOLDOWN_SECONDS,
            'test_code' => $delivery['test_code'] ?? null,
            'error' => $delivery['error'] ?? null,
        ];
    }

    private function sendEmail(bool $testMode, string $to, string $code, int $ttlMinutes): array
    {
        if ($testMode) {
            return ['status' => PhoneVerification::STATUS_TEST, 'provider' => 'mail', 'test_code' => $code];
        }

        try {
            Mail::to($to)->send(new VerificationCodeMail($code, $ttlMinutes));
        } catch (\Throwable $e) {
            report($e);

            return ['status' => PhoneVerification::STATUS_FAILED, 'provider' => 'mail', 'error' => 'The verification email could not be sent.'];
        }

        return ['status' => PhoneVerification::STATUS_SENT, 'provider' => 'mail'];
    }

    /** Checks a code and returns a one-time token that signup must present. */
    public function verify(string $channel, string $destination, string $code, string $purpose = self::PURPOSE_SIGNUP): array
    {
        $target = $this->normalize($channel, $destination);
        if ($target === null) {
            throw ValidationException::withMessages(['destination' => 'Enter a valid destination.']);
        }

        $row = PhoneVerification::query()
            ->where('channel', $channel)
            ->where('destination', $target)
            ->where('purpose', $purpose)
            ->whereNull('verified_at')
            ->whereNull('consumed_at')
            ->latest('id')
            ->first();

        if (! $row || $row->expires_at->isPast()) {
            throw ValidationException::withMessages(['code' => 'That code has expired. Ask for a new one.']);
        }

        if ($row->attempts >= $row->max_attempts) {
            throw ValidationException::withMessages(['code' => 'Too many wrong attempts. Ask for a new code.']);
        }

        if (! Hash::check(trim($code), (string) $row->code_hash)) {
            $row->increment('attempts');
            throw ValidationException::withMessages(['code' => 'That code is not correct.']);
        }

        $token = Str::random(48);
        $row->forceFill([
            'verified_at' => now(),
            'token_hash' => hash('sha256', $token),
            'token_expires_at' => now()->addMinutes(self::TOKEN_TTL_MINUTES),
        ])->save();

        return [
            'verification_token' => $token,
            'destination' => $target,
            'expires_in' => self::TOKEN_TTL_MINUTES * 60,
        ];
    }

    /** Uses up a verification token. False when it is unknown, expired or already used. */
    public function consume(string $channel, string $destination, string $token, string $purpose = self::PURPOSE_SIGNUP): bool
    {
        $target = $this->normalize($channel, $destination);
        if ($target === null || trim($token) === '') {
            return false;
        }

        $row = PhoneVerification::query()
            ->where('channel', $channel)
            ->where('destination', $target)
            ->where('purpose', $purpose)
            ->where('token_hash', hash('sha256', trim($token)))
            ->whereNull('consumed_at')
            ->latest('id')
            ->first();

        if (! $row || $row->verified_at === null) {
            return false;
        }

        if ($row->token_expires_at !== null && $row->token_expires_at->isPast()) {
            return false;
        }

        $row->forceFill(['consumed_at' => now()])->save();

        return true;
    }
}