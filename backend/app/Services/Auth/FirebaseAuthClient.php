<?php

namespace App\Services\Auth;

use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

/**
 * Firebase Auth over the Identity Toolkit REST API.
 *
 * Firebase is the mailer only: it owns delivery of verification and password
 * reset messages, because its emails come from a domain Google already signs
 * for. Laravel keeps owning sessions and the password hash; the two are kept in
 * step by resetting the Firebase password with the same oobCode the user used,
 * so nobody ever holds a password the other side does not know.
 */
class FirebaseAuthClient
{
    public const ERROR_EMAIL_EXISTS = 'EMAIL_EXISTS';
    public const ERROR_EMAIL_NOT_FOUND = 'EMAIL_NOT_FOUND';
    public const ERROR_INVALID_OOB_CODE = 'INVALID_OOB_CODE';
    public const ERROR_EXPIRED_OOB_CODE = 'EXPIRED_OOB_CODE';

    public function isConfigured(): bool
    {
        return trim((string) config('services.firebase.api_key')) !== '';
    }

    /**
     * Mirror a Laravel user into Firebase so Firebase can send to that address.
     *
     * The Firebase password is random and never stored: sign-in stays with
     * Laravel, and a reset replaces it with whatever the user picks later.
     */
    public function ensureUser(string $email): void
    {
        $response = $this->post('accounts:signUp', [
            'email' => $email,
            'password' => $this->randomPassword(),
            'returnSecureToken' => true,
        ]);

        if ($response->failed() && $this->errorCode($response) !== self::ERROR_EMAIL_EXISTS) {
            $this->fail('accounts:signUp', $response);
        }
    }

    /**
     * Ask Firebase to email a password reset link that comes back to our page.
     */
    public function sendPasswordReset(string $email): void
    {
        $response = $this->post('accounts:sendOobCode', [
            'requestType' => 'PASSWORD_RESET',
            'email' => $email,
            'continueUrl' => (string) config('services.firebase.continue_url'),
        ]);

        if ($response->failed()) {
            $this->fail('accounts:sendOobCode', $response);
        }
    }

    /**
     * Set the Firebase password from the oobCode in the emailed link.
     *
     * @return string the address the code belongs to
     */
    public function resetPassword(string $oobCode, string $newPassword): string
    {
        $response = $this->post('accounts:resetPassword', [
            'oobCode' => $oobCode,
            'newPassword' => $newPassword,
        ]);

        if ($response->failed()) {
            $this->fail('accounts:resetPassword', $response);
        }

        return (string) $response->json('email');
    }

    /**
     * Confirm an address from the verification link, returning its email.
     */
    public function confirmEmail(string $oobCode): string
    {
        $response = $this->post('accounts:update', ['oobCode' => $oobCode]);

        if ($response->failed()) {
            $this->fail('accounts:update', $response);
        }

        return (string) $response->json('email');
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function post(string $path, array $payload): Response
    {
        if (! $this->isConfigured()) {
            throw new RuntimeException('Firebase Auth is not configured (FIREBASE_WEB_API_KEY is empty).');
        }

        $url = rtrim((string) config('services.firebase.base_url'), '/').'/'.$path
            .'?key='.urlencode((string) config('services.firebase.api_key'));

        return Http::timeout((int) config('services.firebase.timeout', 15))
            ->acceptJson()
            ->asJson()
            ->post($url, $payload);
    }

    private function errorCode(Response $response): string
    {
        return (string) ($response->json('error.message') ?? '');
    }

    private function fail(string $call, Response $response): never
    {
        $code = $this->errorCode($response) ?: ('HTTP '.$response->status());

        Log::warning('firebase.auth.call_failed', ['call' => $call, 'code' => $code]);

        throw new FirebaseAuthException($call.' failed: '.$code, $code);
    }

    private function randomPassword(): string
    {
        return bin2hex(random_bytes(24));
    }
}
