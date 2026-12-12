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
 * for. Laravel keeps owning sessions and the password hash.
 */
class FirebaseAuthClient
{
    public const ERROR_EMAIL_EXISTS = 'EMAIL_EXISTS';
    public const ERROR_EMAIL_NOT_FOUND = 'EMAIL_NOT_FOUND';
    public const ERROR_INVALID_OOB_CODE = 'INVALID_OOB_CODE';
    public const ERROR_EXPIRED_OOB_CODE = 'EXPIRED_OOB_CODE';
    public const ERROR_INVALID_PASSWORD = 'INVALID_PASSWORD';
    public const ERROR_OPERATION_NOT_ALLOWED = 'OPERATION_NOT_ALLOWED';

    /** The language of the templates Firebase sends for us. */
    private const MAIL_LOCALE = 'ar';

    public function isConfigured(): bool
    {
        return trim((string) config('services.firebase.api_key')) !== '';
    }

    /**
     * Mirror a Laravel user into Firebase so Firebase can send to that address.
     *
     * The Firebase password is derived from the application key and the address,
     * never stored: sign-in stays with Laravel, and a reset puts the derived value
     * back once the code is spent. Deriving it is what makes a verification link
     * possible at all, because Firebase only mails a verification link for an
     * account it can authenticate first.
     */
    public function ensureUser(string $email): void
    {
        $response = $this->post('accounts:signUp', [
            'email' => $email,
            'password' => $this->mirrorPassword($email),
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
     * Ask Firebase to email a verification link that comes back to our page.
     *
     * Firebase only sends a verification link for a user it can authenticate, so
     * the mirrored account is signed in first and the ID token that comes back is
     * what the send call carries.
     */
    public function sendEmailVerification(string $email, ?string $continueUrl = null): void
    {
        $this->ensureUser($email);
        $idToken = $this->signIn($email);

        $response = $this->post('accounts:sendOobCode', [
            'requestType' => 'VERIFY_EMAIL',
            'idToken' => $idToken,
            'continueUrl' => $continueUrl ?? $this->verifyContinueUrl(),
        ]);

        if ($response->failed()) {
            $this->fail('accounts:sendOobCode', $response);
        }
    }

    /**
     * The page a verification link lands on. It is always the product site: the
     * API host answers JSON, so a link pointing there cannot finish the flow.
     */
    public function verifyContinueUrl(): string
    {
        $configured = trim((string) config('services.firebase.verify_continue_url'));

        if ($configured !== '') {
            return $configured;
        }

        return rtrim((string) config('services.google.frontend_url', config('app.url')), '/').'/verify-email';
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

        $email = (string) $response->json('email');

        // Firebase now holds the password the user just picked. That is not the
        // derived mirror this app signs the account in with, and sending the next
        // verification message depends on that sign-in, so the mirror goes back.
        $this->restoreMirrorPassword($email, $newPassword);

        return $email;
    }

    /**
     * Put the derived mirror password back after a reset replaced it.
     *
     * Best effort on purpose: the user's reset already succeeded, so nothing here
     * may fail it. A failed restore only costs the next verification message, and
     * it is logged rather than thrown.
     */
    private function restoreMirrorPassword(string $email, string $chosenPassword): void
    {
        if (trim($email) === '' || $chosenPassword === '') {
            return;
        }

        try {
            $idToken = $this->signInWithPassword($email, $chosenPassword);

            $response = $this->post('accounts:update', [
                'idToken' => $idToken,
                'password' => $this->mirrorPassword($email),
            ]);

            if ($response->failed()) {
                Log::warning('firebase.auth.mirror_restore_failed', [
                    'call' => 'accounts:update',
                    'code' => $this->errorCode($response) ?: ('HTTP '.$response->status()),
                ]);
            }
        } catch (\Throwable $e) {
            Log::warning('firebase.auth.mirror_restore_failed', [
                'call' => 'accounts:signInWithPassword',
                'reason' => $e->getMessage(),
            ]);
        }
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
     * Whether Firebase already considers this address proven.
     *
     * The mirrored account is the only handle this app holds on the Firebase user,
     * so it signs in with the derived password and then asks who that token belongs
     * to. The sign-in answer itself carries no verified flag: its documented body is
     * kind, localId, email, displayName, idToken, registered, profilePicture, the
     * oauth fields, refreshToken, expiresIn and the mfa fields, and nothing else
     * (https://cloud.google.com/identity-platform/docs/reference/rest/v1/accounts/signInWithPassword).
     * Reading a flag off that answer yields false for every account, proven or not,
     * so the flag is taken from accounts:lookup, where the account record carries it
     * as a real boolean
     * (https://cloud.google.com/identity-platform/docs/reference/rest/v1/UserInfo).
     *
     * Null when Firebase cannot be asked: mail-provider trouble must never turn a
     * page request into an error, and "we could not find out" must never be read as
     * "not verified".
     */
    public function emailVerified(string $email): ?bool
    {
        if (! $this->isConfigured() || trim($email) === '') {
            return null;
        }

        try {
            $signIn = $this->post('accounts:signInWithPassword', [
                'email' => $email,
                'password' => $this->mirrorPassword($email),
                'returnSecureToken' => true,
            ]);

            if ($signIn->failed()) {
                Log::warning('firebase.auth.email_verified_unavailable', [
                    'call' => 'accounts:signInWithPassword',
                    'code' => $this->errorCode($signIn) ?: ('HTTP '.$signIn->status()),
                ]);

                return null;
            }

            $idToken = (string) $signIn->json('idToken');

            if ($idToken === '') {
                Log::warning('firebase.auth.email_verified_unavailable', [
                    'call' => 'accounts:signInWithPassword',
                    'code' => 'NO_ID_TOKEN',
                ]);

                return null;
            }

            $lookup = $this->post('accounts:lookup', ['idToken' => $idToken]);

            if ($lookup->failed()) {
                Log::warning('firebase.auth.email_verified_unavailable', [
                    'call' => 'accounts:lookup',
                    'code' => $this->errorCode($lookup) ?: ('HTTP '.$lookup->status()),
                ]);

                return null;
            }

            $verified = $lookup->json('users.0.emailVerified');

            return is_bool($verified) ? $verified : null;
        } catch (\Throwable $e) {
            Log::warning('firebase.auth.email_verified_unavailable', ['reason' => $e->getMessage()]);

            return null;
        }
    }

    /**
     * Sign the mirrored account in and return its ID token.
     */
    private function signIn(string $email): string
    {
        return $this->signInWithPassword($email, $this->mirrorPassword($email));
    }

    /**
     * Sign the account in with an explicit password and return its ID token.
     */
    private function signInWithPassword(string $email, string $password): string
    {
        $response = $this->post('accounts:signInWithPassword', [
            'email' => $email,
            'password' => $password,
            'returnSecureToken' => true,
        ]);

        if ($response->failed()) {
            $this->fail('accounts:signInWithPassword', $response);
        }

        $token = (string) $response->json('idToken');

        if ($token === '') {
            throw new FirebaseAuthException('accounts:signInWithPassword returned no idToken', 'NO_ID_TOKEN');
        }

        return $token;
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
            ->withHeaders(['X-Firebase-Locale' => self::MAIL_LOCALE])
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

    /**
     * The password this app sets on the mirrored Firebase account.
     *
     * Derived, so it is never stored and every process computes the same value. It
     * only guards an account that holds nothing but an email address.
     */
    private function mirrorPassword(string $email): string
    {
        $key = (string) config('app.key');

        if ($key === '') {
            throw new RuntimeException('APP_KEY is empty, so the Firebase mirror password cannot be derived.');
        }

        return 'mirror-'.hash_hmac('sha256', 'firebase-mirror:'.mb_strtolower(trim($email)), $key);
    }
}
