<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/**
 * The reset flow with Firebase as the mailer: Firebase emails the link, our API
 * finishes the job so the Laravel password and the Firebase password stay the
 * same, and switching the driver back keeps the old mailer working.
 */
class FirebaseAuthFlowTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();

        config([
            'services.firebase.api_key' => 'test-web-api-key',
            'services.firebase.base_url' => 'https://identitytoolkit.googleapis.com/v1',
            'services.firebase.continue_url' => 'https://qarrarat.pages.dev/reset-password',
            'services.firebase.driver' => 'firebase',
        ]);
    }

    public function test_forgot_password_lets_firebase_send_the_link(): void
    {
        Notification::fake();
        Http::fake([
            'identitytoolkit.googleapis.com/*' => Http::response(['email' => 'user@example.com']),
        ]);

        User::factory()->create(['email' => 'user@example.com']);

        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'user@example.com'])->assertOk();

        Http::assertSent(fn ($request) => str_contains($request->url(), 'accounts:sendOobCode')
            && $request->data()['requestType'] === 'PASSWORD_RESET');
        Notification::assertNothingSent();
    }

    public function test_a_firebase_failure_still_sends_the_old_link(): void
    {
        Notification::fake();
        Http::fake([
            'identitytoolkit.googleapis.com/*' => Http::response(
                ['error' => ['message' => 'EMAIL_NOT_FOUND']],
                400
            ),
        ]);

        $user = User::factory()->create(['email' => 'user@example.com']);

        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'user@example.com'])->assertOk();

        Notification::assertSentTo($user, ResetPassword::class);
    }

    public function test_the_emailed_code_sets_the_new_password_and_revokes_tokens(): void
    {
        Http::fake([
            'identitytoolkit.googleapis.com/*' => Http::response(['email' => 'user@example.com']),
        ]);

        $user = User::factory()->create(['email' => 'user@example.com']);
        $user->createToken('web');
        $this->assertSame(1, $user->tokens()->count());

        $this->postJson('/api/v1/auth/firebase/reset', [
            'oobCode' => 'oob-code-123',
            'password' => 'Brand-New-Passw0rd!',
            'password_confirmation' => 'Brand-New-Passw0rd!',
        ])->assertOk();

        $this->assertTrue(Hash::check('Brand-New-Passw0rd!', $user->fresh()->password));
        $this->assertSame(0, $user->tokens()->count());
    }

    public function test_an_expired_code_is_refused_without_touching_the_password(): void
    {
        Http::fake([
            'identitytoolkit.googleapis.com/*' => Http::response(
                ['error' => ['message' => 'INVALID_OOB_CODE']],
                400
            ),
        ]);

        $user = User::factory()->create(['email' => 'user@example.com']);
        $before = $user->password;

        $this->postJson('/api/v1/auth/firebase/reset', [
            'oobCode' => 'bad-code',
            'password' => 'Brand-New-Passw0rd!',
            'password_confirmation' => 'Brand-New-Passw0rd!',
        ])->assertStatus(422);

        $this->assertSame($before, $user->fresh()->password);
    }

    public function test_switching_the_driver_back_uses_the_old_mailer(): void
    {
        Notification::fake();
        Http::fake();
        config(['services.firebase.driver' => 'laravel']);

        $user = User::factory()->create(['email' => 'user@example.com']);

        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'user@example.com'])->assertOk();

        Http::assertNothingSent();
        Notification::assertSentTo($user, ResetPassword::class);
    }
}
