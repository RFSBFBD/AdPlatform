<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class PasswordResetTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
    }

    public function test_forgot_password_sends_link_to_registered_email(): void
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'owner@example.com']);

        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'owner@example.com'])
            ->assertOk()
            ->assertJson(['success' => true]);

        Notification::assertSentTo($user, ResetPassword::class);
    }

    public function test_forgot_password_sends_link_to_pending_and_suspended_accounts(): void
    {
        Notification::fake();

        foreach (['pending', 'suspended'] as $status) {
            $user = User::factory()->create([
                'email' => $status . '-reset@example.com',
                'status' => $status,
            ]);

            $response = $this->postJson('/api/v1/auth/forgot-password', ['email' => $user->email]);
            $response->assertOk()->assertJson(['success' => true]);

            Notification::assertSentTo($user, \Illuminate\Auth\Notifications\ResetPassword::class);
        }
    }

    public function test_forgot_password_answer_does_not_reveal_unknown_email(): void
    {
        Notification::fake();

        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'ghost@example.com'])
            ->assertOk()
            ->assertJson(['success' => true]);

        Notification::assertNothingSent();
    }

    public function test_reset_password_with_valid_token_and_old_tokens_die(): void
    {
        $user = User::factory()->create(['email' => 'reset@example.com']);
        $oldToken = $user->createToken('old-session')->plainTextToken;
        $token = Password::createToken($user);

        $this->postJson('/api/v1/auth/reset-password', [
            'email' => 'reset@example.com',
            'token' => $token,
            'password' => 'New-Password-9!',
            'password_confirmation' => 'New-Password-9!',
        ])->assertOk()->assertJson(['success' => true]);

        $this->assertTrue(Hash::check('New-Password-9!', $user->fresh()->password));
        $this->assertSame(0, $user->fresh()->tokens()->count());
    }

    public function test_reset_password_rejects_bad_token(): void
    {
        User::factory()->create(['email' => 'reset2@example.com']);

        $this->postJson('/api/v1/auth/reset-password', [
            'email' => 'reset2@example.com',
            'token' => 'wrong-token',
            'password' => 'New-Password-9!',
            'password_confirmation' => 'New-Password-9!',
        ])->assertStatus(422);
    }
}
