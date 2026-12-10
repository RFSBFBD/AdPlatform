<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * A reset must not leave the Firebase mirror password behind.
 *
 * Firebase is the mailer only, and it mails a verification link for an account it
 * can authenticate first: the app signs the mirrored account in with a password
 * derived from APP_KEY and the address. Spending a reset code sets that account's
 * password to whatever the user picked, which would break every later verification
 * send for that address. The reset therefore signs in with the new password and
 * writes the derived one back, best effort: the reset itself must still succeed.
 */
class FirebasePasswordResetMirrorTest extends TestCase
{
    use RefreshDatabase;

    private const NEW_PASSWORD = 'NewPassword!123';

    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();

        config([
            'services.firebase.api_key' => 'test-web-api-key',
            'services.firebase.base_url' => 'https://identitytoolkit.googleapis.com/v1',
        ]);
    }

    private function reset(array $overrides = []): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('/api/v1/auth/firebase/reset', array_merge([
            'oobCode' => 'reset-code',
            'password' => self::NEW_PASSWORD,
            'password_confirmation' => self::NEW_PASSWORD,
        ], $overrides));
    }

    public function test_a_reset_spends_the_code_then_puts_the_derived_password_back(): void
    {
        Http::fake([
            'identitytoolkit.googleapis.com/v1/accounts:resetPassword*' => Http::response([
                'email' => 'user@example.com',
                'requestType' => 'PASSWORD_RESET',
            ]),
            'identitytoolkit.googleapis.com/v1/accounts:signInWithPassword*' => Http::response([
                'idToken' => 'chosen-password-token',
            ]),
            'identitytoolkit.googleapis.com/v1/accounts:update*' => Http::response([
                'email' => 'user@example.com',
            ]),
        ]);

        $user = User::factory()->create([
            'email' => 'user@example.com',
            'password' => 'OldPassword!123',
        ]);

        $this->reset()->assertOk()->assertJsonPath('success', true);

        // The code is spent with the password the user picked.
        Http::assertSent(fn ($request) => str_contains($request->url(), 'accounts:resetPassword')
            && $request->data()['oobCode'] === 'reset-code'
            && $request->data()['newPassword'] === self::NEW_PASSWORD);

        // The mirror is signed in with that same password to get an ID token.
        Http::assertSent(fn ($request) => str_contains($request->url(), 'accounts:signInWithPassword')
            && $request->data()['email'] === 'user@example.com'
            && $request->data()['password'] === self::NEW_PASSWORD);

        // The derived password goes back, so the next verification send can sign in.
        Http::assertSent(function ($request) {
            if (! str_contains($request->url(), 'accounts:update')) {
                return false;
            }

            $body = $request->data();

            return ($body['idToken'] ?? null) === 'chosen-password-token'
                && str_starts_with((string) ($body['password'] ?? ''), 'mirror-');
        });

        $this->assertTrue(Hash::check(self::NEW_PASSWORD, (string) $user->fresh()->password));
    }

    public function test_a_reset_still_succeeds_when_the_mirror_cannot_be_signed_in(): void
    {
        Http::fake([
            'identitytoolkit.googleapis.com/v1/accounts:resetPassword*' => Http::response([
                'email' => 'user@example.com',
            ]),
            'identitytoolkit.googleapis.com/v1/accounts:signInWithPassword*' => Http::response([
                'error' => ['message' => 'INVALID_PASSWORD'],
            ], 400),
        ]);

        $user = User::factory()->create([
            'email' => 'user@example.com',
            'password' => 'OldPassword!123',
        ]);

        $this->reset()->assertOk()->assertJsonPath('success', true);

        $this->assertTrue(Hash::check(self::NEW_PASSWORD, (string) $user->fresh()->password));
    }

    public function test_a_reset_still_succeeds_when_the_password_write_back_is_refused(): void
    {
        Http::fake([
            'identitytoolkit.googleapis.com/v1/accounts:resetPassword*' => Http::response([
                'email' => 'user@example.com',
            ]),
            'identitytoolkit.googleapis.com/v1/accounts:signInWithPassword*' => Http::response([
                'idToken' => 'chosen-password-token',
            ]),
            'identitytoolkit.googleapis.com/v1/accounts:update*' => Http::response([
                'error' => ['message' => 'PASSWORD_DOES_NOT_MEET_REQUIREMENTS'],
            ], 400),
        ]);

        $user = User::factory()->create([
            'email' => 'user@example.com',
            'password' => 'OldPassword!123',
        ]);

        $this->reset()->assertOk()->assertJsonPath('success', true);

        $this->assertTrue(Hash::check(self::NEW_PASSWORD, (string) $user->fresh()->password));
    }
}
