<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Tests\TestCase;

class SecurityAuditFixesTest extends TestCase
{
    use DatabaseTransactions;

    private const PW = 'Test-Only-Password-1!';

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
        User::where('email', 'admin@adplatform.local')->update(['password' => Hash::make(self::PW)]);
    }

    public function test_suspended_user_with_existing_token_loses_access(): void
    {
        $user = User::create(['name' => 'T', 'email' => 'sus@example.test', 'password' => Hash::make(self::PW)]);
        $user->forceFill(['status' => 'active'])->save();
        $token = $user->createToken('t')->plainTextToken;

        $this->withHeader('Authorization', "Bearer $token")->getJson('/api/v1/auth/me')->assertOk();

        $user->update(['status' => 'suspended']);
        $this->app['auth']->forgetGuards();

        $this->withHeader('Authorization', "Bearer $token")->getJson('/api/v1/auth/me')
            ->assertStatus(403)->assertJsonPath('error.code', 'ACCOUNT_SUSPENDED');
    }

    public function test_login_is_limited_per_ip_even_across_different_emails(): void
    {
        RateLimiter::clear('login-ip:127.0.0.1');
        $last = null;
        for ($i = 0; $i < 22; $i++) {
            $last = $this->postJson('/api/v1/auth/login', ['email' => "nobody$i@example.test", 'password' => 'x']);
        }
        $last->assertStatus(429);
    }

    public function test_health_does_not_expose_environment_name(): void
    {
        $this->getJson('/api/v1/health')->assertJsonMissingPath('environment');
    }

    public function test_sanctum_tokens_expire_by_default(): void
    {
        $this->assertNotNull(config('sanctum.expiration'));
    }
}
