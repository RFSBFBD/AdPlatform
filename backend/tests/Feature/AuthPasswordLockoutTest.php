<?php

namespace Tests\Feature;

use App\Models\AgencySubscription;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

/** Password rule and per-address sign-in lock. */
class AuthPasswordLockoutTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
    }

    private function agency(string $email = 'lock@example.com'): User
    {
        $u = User::create(['name' => 'L', 'email' => $email, 'password' => 'Password123!', 'status' => 'active']);
        $u->forceFill(['email_verified_at' => now()])->save();
        $u->assignRole('Agency');
        AgencySubscription::create(['user_id' => $u->id, 'plan' => 'agency', 'status' => 'active', 'current_period_end' => now()->addMonth(), 'whatsapp' => '+201055370118']);

        return $u;
    }

    private function signup(string $password): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('/api/v1/auth/register', [
            'name' => 'New', 'email' => 'new' . uniqid() . '@example.com', 'password' => $password, 'password_confirmation' => $password,
            'whatsapp' => '+201055370118', 'plan' => 'starter',
        ]);
    }

    public function test_signup_refuses_short_or_letters_only_or_numbers_only_passwords(): void
    {
        foreach (['password', 'Short1', 'onlyletterslong', '12345678901234'] as $weak) {
            $this->signup($weak)->assertStatus(422)->assertJsonValidationErrors('password');
        }
        $this->signup('GoodPass12345')->assertStatus(201);
    }

    public function test_reset_applies_the_same_password_rule(): void
    {
        $u = $this->agency();
        $token = Password::createToken($u);
        $body = ['token' => $token, 'email' => $u->email];

        $this->postJson('/api/v1/auth/reset-password', $body + ['password' => 'password', 'password_confirmation' => 'password'])
            ->assertStatus(422)->assertJsonValidationErrors('password');
        $this->postJson('/api/v1/auth/reset-password', $body + ['password' => 'Fresh-Pass-2026', 'password_confirmation' => 'Fresh-Pass-2026'])->assertOk();
    }

    public function test_an_account_locks_after_failed_signins_from_many_ips_and_reset_unlocks_it(): void
    {
        $u = $this->agency();

        // Each attempt comes from a different address, so the per-IP limit never trips.
        for ($i = 1; $i <= 20; $i++) {
            $this->withServerVariables(['REMOTE_ADDR' => "10.0.0.$i"])
                ->postJson('/api/v1/auth/login', ['email' => $u->email, 'password' => "wrong-$i"])->assertStatus(401);
        }

        // The right password is refused while the account is locked, from yet another address.
        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.99'])
            ->postJson('/api/v1/auth/login', ['email' => $u->email, 'password' => 'Password123!'])
            ->assertStatus(429)->assertJsonPath('error.code', 'RATE_LIMIT_EXCEEDED');

        // Resetting the password through the mailbox lifts the lock.
        $token = Password::createToken($u);
        $this->postJson('/api/v1/auth/reset-password', ['token' => $token, 'email' => $u->email, 'password' => 'Fresh-Pass-2026', 'password_confirmation' => 'Fresh-Pass-2026'])->assertOk();
        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.98'])
            ->postJson('/api/v1/auth/login', ['email' => $u->email, 'password' => 'Fresh-Pass-2026'])->assertOk();
    }

    public function test_a_few_typos_do_not_lock_and_a_good_signin_clears_the_count(): void
    {
        $u = $this->agency('typo@example.com');
        for ($i = 1; $i <= 4; $i++) {
            $this->postJson('/api/v1/auth/login', ['email' => $u->email, 'password' => "typo-$i"])->assertStatus(401);
        }
        $this->postJson('/api/v1/auth/login', ['email' => $u->email, 'password' => 'Password123!'])->assertOk();
        $this->assertSame(0, RateLimiter::attempts('login:account:' . $u->email));
    }

    public function test_other_addresses_are_not_locked_by_someone_elses_failures(): void
    {
        $locked = $this->agency('locked@example.com');
        $other = $this->agency('other@example.com');
        for ($i = 1; $i <= 20; $i++) {
            $this->withServerVariables(['REMOTE_ADDR' => "10.1.0.$i"])->postJson('/api/v1/auth/login', ['email' => $locked->email, 'password' => "bad-$i"]);
        }
        $this->postJson('/api/v1/auth/login', ['email' => $other->email, 'password' => 'Password123!'])->assertOk();
    }
}
