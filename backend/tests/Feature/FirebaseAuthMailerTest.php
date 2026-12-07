<?php

namespace Tests\Feature;

use App\Services\Auth\FirebaseAuthClient;
use App\Services\Auth\FirebaseAuthException;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Tests\TestCase;

/**
 * Firebase Auth is the mailer for verification and password-reset messages.
 * These tests pin the exact REST calls and how provider errors surface, with no
 * real Firebase project involved.
 */
class FirebaseAuthMailerTest extends TestCase
{
    private function client(): FirebaseAuthClient
    {
        config([
            'services.firebase.api_key' => 'test-web-api-key',
            'services.firebase.base_url' => 'https://identitytoolkit.googleapis.com/v1',
            'services.firebase.continue_url' => 'https://qarrarat.pages.dev/reset-password',
        ]);

        return new FirebaseAuthClient();
    }

    public function test_it_sends_a_password_reset_link_that_returns_to_our_page(): void
    {
        Http::fake([
            'identitytoolkit.googleapis.com/*' => Http::response(['email' => 'user@example.com']),
        ]);

        $this->client()->sendPasswordReset('user@example.com');

        Http::assertSent(function ($request) {
            $body = $request->data();

            return str_contains($request->url(), 'accounts:sendOobCode')
                && $body['requestType'] === 'PASSWORD_RESET'
                && $body['email'] === 'user@example.com'
                && $body['continueUrl'] === 'https://qarrarat.pages.dev/reset-password';
        });
    }

    public function test_it_resets_the_firebase_password_with_the_oob_code(): void
    {
        Http::fake([
            'identitytoolkit.googleapis.com/*' => Http::response(['email' => 'user@example.com']),
        ]);

        $email = $this->client()->resetPassword('oob-code-123', 'new-password-123');

        $this->assertSame('user@example.com', $email);
        Http::assertSent(function ($request) {
            $body = $request->data();

            return str_contains($request->url(), 'accounts:resetPassword')
                && $body['oobCode'] === 'oob-code-123'
                && $body['newPassword'] === 'new-password-123';
        });
    }

    public function test_an_invalid_oob_code_surfaces_its_firebase_code(): void
    {
        Http::fake([
            'identitytoolkit.googleapis.com/*' => Http::response(
                ['error' => ['message' => FirebaseAuthClient::ERROR_INVALID_OOB_CODE]],
                400
            ),
        ]);

        try {
            $this->client()->resetPassword('bad-code', 'new-password-123');
            $this->fail('An invalid code should not be accepted.');
        } catch (FirebaseAuthException $e) {
            $this->assertSame(FirebaseAuthClient::ERROR_INVALID_OOB_CODE, $e->firebaseCode());
        }
    }

    public function test_mirroring_a_user_treats_email_exists_as_done(): void
    {
        Http::fake([
            'identitytoolkit.googleapis.com/*' => Http::response(
                ['error' => ['message' => FirebaseAuthClient::ERROR_EMAIL_EXISTS]],
                400
            ),
        ]);

        $this->client()->ensureUser('user@example.com');

        Http::assertSent(fn ($request) => str_contains($request->url(), 'accounts:signUp'));
    }

    public function test_an_unknown_address_is_reported_as_a_firebase_error(): void
    {
        Http::fake([
            'identitytoolkit.googleapis.com/*' => Http::response(
                ['error' => ['message' => FirebaseAuthClient::ERROR_EMAIL_NOT_FOUND]],
                400
            ),
        ]);

        $this->expectException(FirebaseAuthException::class);

        $this->client()->sendPasswordReset('nobody@example.com');
    }

    public function test_confirming_a_verification_link_returns_the_address(): void
    {
        Http::fake([
            'identitytoolkit.googleapis.com/*' => Http::response(['email' => 'user@example.com', 'emailVerified' => true]),
        ]);

        $this->assertSame('user@example.com', $this->client()->confirmEmail('oob-code-verify'));
    }

    public function test_it_refuses_to_call_firebase_without_a_key(): void
    {
        config(['services.firebase.api_key' => null]);

        $this->expectException(RuntimeException::class);

        (new FirebaseAuthClient())->sendPasswordReset('user@example.com');
    }
}
