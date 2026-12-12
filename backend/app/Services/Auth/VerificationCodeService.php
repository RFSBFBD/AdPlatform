<?php

namespace App\Services\Auth;

use App\Mail\VerificationCodeMail;
use App\Models\AgencySubscription;
use App\Models\User;
use App\Models\VerificationCode;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Issues and checks the account verification code. The code always goes to the
 * account email address; the phone number is validated as a real number for its
 * country at signup instead of being code-verified.
 */
class VerificationCodeService
{
    public const PURPOSE_SIGNUP = 'signup';

    private const RESEND_COOLDOWN_SECONDS = 60;
    private const MAX_SENDS_PER_WINDOW = 5;
    private const WINDOW_MINUTES = 60;
    private const MAX_ATTEMPTS = 5;
    private const TOKEN_TTL_MINUTES = 30;
    private const CODE_TTL_MINUTES = 10;

    public function __construct(private readonly FirebaseAuthClient $firebase) {}

    /** Sends a fresh code. Returns the delivery outcome; throws when the address or the pace is not acceptable. */
    public function send(string $destination, string $purpose = self::PURPOSE_SIGNUP, ?string $ip = null): array
    {
        $target = $this->normalizeEmail($destination);
        if ($target === null) {
            throw ValidationException::withMessages(['destination' => 'Enter a valid email address.']);
        }

        $recent = VerificationCode::query()
            ->where('channel', VerificationCode::CHANNEL_EMAIL)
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

        $sentRecently = VerificationCode::query()
            ->where('channel', VerificationCode::CHANNEL_EMAIL)
            ->where('destination', $target)
            ->where('purpose', $purpose)
            ->where('created_at', '>=', now()->subMinutes(self::WINDOW_MINUTES))
            ->count();

        if ($sentRecently >= self::MAX_SENDS_PER_WINDOW) {
            throw ValidationException::withMessages([
                'destination' => 'Too many codes were requested for this address. Try again in an hour.',
            ]);
        }

        $ttl = self::CODE_TTL_MINUTES;
        $code = (string) random_int(100000, 999999);

        $row = VerificationCode::create([
            'channel' => VerificationCode::CHANNEL_EMAIL,
            'destination' => $target,
            'purpose' => $purpose,
            'code_hash' => Hash::make($code),
            'max_attempts' => self::MAX_ATTEMPTS,
            'expires_at' => now()->addMinutes($ttl),
            'delivery_status' => VerificationCode::STATUS_PENDING,
            'ip' => $ip,
        ]);

        $delivery = $this->sendEmail($target, $code, $ttl);

        $row->forceFill([
            'provider' => $delivery['provider'] ?? null,
            'delivery_status' => $delivery['status'] ?? VerificationCode::STATUS_FAILED,
        ])->save();

        return [
            'destination' => $target,
            // Which shape the person should expect: a link they open, or a six-digit code they type.
            // The screen uses this so it never asks for a code that was never sent.
            'mode' => $this->usesFirebaseLinks() ? 'link' : 'code',
            'delivery' => $delivery['status'],
            'provider' => $delivery['provider'] ?? null,
            'expires_in' => $ttl * 60,
            'resend_in' => self::RESEND_COOLDOWN_SECONDS,
            // Never in production: a code that travels in an API response is a public code.
            'test_code' => app()->environment('production') ? null : ($delivery['test_code'] ?? null),
            'error' => $delivery['error'] ?? null,
        ];
    }

    /**
     * Whether a verification email can reach the person right now. The screens ask
     * before they promise anything: a missing transport is a stated fact on the page
     * instead of a silent failure the visitor has to guess at.
     */
    public function deliveryState(): array
    {
        if ($this->usesFirebaseLinks()) {
            return ['available' => true, 'mode' => 'email-link', 'message' => null];
        }

        $mailer = (string) config('mail.default', 'log');

        if (! in_array($mailer, ['log', 'array', ''], true)) {
            return ['available' => true, 'mode' => 'email', 'message' => null];
        }

        // A closed mailer outside production still finishes the flow: the code comes
        // back in the response and the screen shows it as a test code.
        if (! app()->environment('production')) {
            return ['available' => true, 'mode' => 'test', 'message' => null];
        }

        return [
            'available' => false,
            'mode' => 'unavailable',
            'message' => 'Email delivery is not set up yet, so no verification code can be sent. Contact the platform owner on WhatsApp.',
        ];
    }

    /**
     * True when an unused code for this address is still inside its lifetime, so a
     * second screen in the same sign-up does not send a duplicate (and does not get
     * refused by the resend cooldown either).
     */
    public function hasLiveCode(string $destination, string $purpose = self::PURPOSE_SIGNUP): bool
    {
        $target = $this->normalizeEmail($destination);
        if ($target === null) {
            return false;
        }

        return VerificationCode::query()
            ->where('channel', VerificationCode::CHANNEL_EMAIL)
            ->where('destination', $target)
            ->where('purpose', $purpose)
            ->whereNull('consumed_at')
            ->where('expires_at', '>', now())
            ->exists();
    }

    /**
     * Mail goes out through the configured mailer. While the app is not set up to
     * send mail yet (log mailer), the code comes back so the flow still completes
     * and the admin panel shows it.
     */
    private function sendEmail(string $to, string $code, int $ttlMinutes): array
    {
        // With the auth mailer switched to Firebase the message is a link Google
        // delivers from a domain it already signs for. The app's own mailer below
        // stays as the fallback: a provider outage must never leave someone with no
        // way to confirm the address they just signed up with.
        if ($this->usesFirebaseLinks()) {
            try {
                // The link has to finish the signup on whatever device opens it, so the
                // continue URL carries a one-time token that stands in for the session.
                $continueUrl = $this->firebase->verifyContinueUrl().'?t='.$this->issueLinkToken($to);
                $this->firebase->sendEmailVerification($to, $continueUrl);

                return ['status' => VerificationCode::STATUS_SENT, 'provider' => 'firebase-link'];
            } catch (\Throwable $e) {
                Log::warning('auth.verification.firebase_fallback', [
                    'destination' => $to,
                    'reason' => $e->getMessage(),
                ]);
            }
        }

        $mailer = (string) config('mail.default', 'log');
        // Any mailer that actually leaves the app counts, including the Gmail API
        // transport used on Render. Only the local log/array mailers keep the flow closed.
        if (in_array($mailer, ['log', 'array', ''], true)) {
            // Production has no mail transport yet: the flow stays closed and the code
            // never comes back in the response. Outside production the code is returned
            // so local and test runs can finish the flow.
            if (app()->environment('production')) {
                return [
                    'status' => VerificationCode::STATUS_FAILED,
                    'provider' => $mailer,
                    'error' => 'Email delivery is not set up yet, so no code can be sent. Contact the platform owner on WhatsApp.',
                ];
            }

            return ['status' => VerificationCode::STATUS_TEST, 'provider' => $mailer, 'test_code' => $code];
        }

        // A transport hiccup should not cost the person a code. One retry, short backoff,
        // then give up loudly enough that the failure can be explained afterwards.
        $attempts = 0;
        $lastError = null;
        while ($attempts < 2) {
            $attempts++;
            try {
                Mail::to($to)->send(new VerificationCodeMail($code, $ttlMinutes));

                return ['status' => VerificationCode::STATUS_SENT, 'provider' => $mailer, 'attempts' => $attempts];
            } catch (\Throwable $e) {
                $lastError = $e;
                report($e);
                if ($attempts === 1) {
                    usleep(750000);
                }
            }
        }

        // Structured, greppable, with the reason the transport gave us: the row in
        // verification_codes has no column for it, so the log line is the record.
        Log::error('mail.verification.failed', [
            'destination' => $to,
            'provider' => $mailer,
            'attempts' => $attempts,
            'reason' => $lastError?->getMessage(),
        ]);

        return [
            'status' => VerificationCode::STATUS_FAILED,
            'provider' => $mailer,
            'attempts' => $attempts,
            'error' => 'The verification email could not be sent.',
        ];

        return ['status' => VerificationCode::STATUS_SENT, 'provider' => $mailer];
    }

    /** Checks a code and returns a one-time token that marks it used. */
    public function verify(string $destination, string $code, string $purpose = self::PURPOSE_SIGNUP): array
    {
        $target = $this->normalizeEmail($destination);
        if ($target === null) {
            throw ValidationException::withMessages(['destination' => 'Enter a valid email address.']);
        }

        $row = VerificationCode::query()
            ->where('channel', VerificationCode::CHANNEL_EMAIL)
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

        // A hash that is not bcrypt at all makes Hash::check throw instead of
        // returning false, which turned a wrong code into a 500. A stored hash we
        // cannot read is a failed check, nothing more.
        $matches = false;
        try {
            $matches = Hash::check(trim($code), (string) $row->code_hash);
        } catch (\RuntimeException) {
            $matches = false;
        }

        if (! $matches) {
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
    public function consume(string $destination, string $token, string $purpose = self::PURPOSE_SIGNUP): bool
    {
        $target = $this->normalizeEmail($destination);
        if ($target === null || trim($token) === '') {
            return false;
        }

        $row = VerificationCode::query()
            ->where('channel', VerificationCode::CHANNEL_EMAIL)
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

    private function normalizeEmail(string $value): ?string
    {
        $trimmed = strtolower(trim($value));

        return filter_var($trimmed, FILTER_VALIDATE_EMAIL) ? $trimmed : null;
    }

    /** True when verification mail is delivered by Firebase instead of the app's mailer. */
    private function usesFirebaseLinks(): bool
    {
        return (string) config('services.firebase.driver', 'laravel') === 'firebase'
            && $this->firebase->isConfigured();
    }

    /**
     * Everything that happens the moment an address is proven: the flag and the
     * trial clock. Both confirmation routes call it, so a link and a six-digit code
     * can never open an account differently.
     */
    /**
     * A token that lets the emailed link finish the sign-up without a browser
     * session: Firebase proves the address, and this token says which account it
     * belongs to. It is single use and short lived, and only its hash is stored.
     */
    public function issueLinkToken(string $email): string
    {
        $token = Str::random(64);

        Cache::put($this->linkTokenKey($token), $this->normalizeEmail($email), now()->addMinutes(self::TOKEN_TTL_MINUTES));

        return $token;
    }

    /** Spends a link token. Returns the account it belonged to, or null once used or expired. */
    public function consumeLinkToken(string $token): ?User
    {
        if ($token === '') {
            return null;
        }

        $email = Cache::pull($this->linkTokenKey($token));

        if (! is_string($email) || $email === '') {
            return null;
        }

        return User::query()->where('email', $email)->first();
    }

    private function linkTokenKey(string $token): string
    {
        return 'auth:verify-link:'.hash('sha256', $token);
    }

    public function activateAfterVerification(User $user): void
    {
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
    }
}
