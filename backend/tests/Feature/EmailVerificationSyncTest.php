<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * The proven-address flag is read back from Firebase.
 *
 * Firebase's action page consumes the oobCode and redirects to the continue URL
 * without it, so the link never reaches our confirm endpoint. These tests pin the
 * fallback: the account status page and login both ask Firebase whether the
 * address is proven and adopt the answer when it is.
 */
class EmailVerificationSyncTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'services.firebase.api_key' => 'test-web-api-key',
            'services.firebase.base_url' => 'https://identitytoolkit.googleapis.com/v1',
            'services.firebase.driver' => 'firebase',
        ]);
    }

    private function fakeFirebase(bool $verified): void
    {
        Http::fake([
            'identitytoolkit.googleapis.com/v1/accounts:signInWithPassword*' => Http::response([
                'idToken' => 'mirror-token',
                'emailVerified' => $verified,
            ]),
        ]);
    }

    private function unverifiedPendingUser(): User
    {
        return User::factory()->unverified()->create([
            'email' => 'unverified@example.com',
            'status' => 'pending',
        ]);
    }

    public function test_the_status_page_adopts_a_verified_address_from_firebase(): void
    {
        $user = $this->unverifiedPendingUser();
        $this->fakeFirebase(true);

        Sanctum::actingAs($user, ['account-status']);

        $this->getJson('/api/v1/auth/status')
            ->assertOk()
            ->assertJsonPath('data.email_verified', true);

        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_the_status_page_leaves_an_unverified_address_alone(): void
    {
        $user = $this->unverifiedPendingUser();
        $this->fakeFirebase(false);

        Sanctum::actingAs($user, ['account-status']);

        $this->getJson('/api/v1/auth/status')
            ->assertOk()
            ->assertJsonPath('data.email_verified', false);

        $this->assertNull($user->fresh()->email_verified_at);
    }

    public function test_a_firebase_failure_leaves_the_status_page_working(): void
    {
        $user = $this->unverifiedPendingUser();

        Http::fake([
            'identitytoolkit.googleapis.com/v1/accounts:signInWithPassword*' => Http::response(
                ['error' => ['message' => 'INTERNAL_ERROR']],
                500,
            ),
        ]);

        Sanctum::actingAs($user, ['account-status']);

        $this->getJson('/api/v1/auth/status')
            ->assertOk()
            ->assertJsonPath('data.email_verified', false);

        $this->assertNull($user->fresh()->email_verified_at);
    }

    public function test_login_adopts_a_verified_address_before_it_answers(): void
    {
        $user = $this->unverifiedPendingUser();
        $this->fakeFirebase(true);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'unverified@example.com',
            'password' => 'password',
        ])->assertStatus(403)->assertJsonPath('error.code', 'ACCOUNT_PENDING');

        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_an_already_verified_account_does_not_ask_firebase_again(): void
    {
        $user = User::factory()->create(['email' => 'verified@example.com']);

        Http::fake();

        Sanctum::actingAs($user, ['account-status']);

        $this->getJson('/api/v1/auth/status')
            ->assertOk()
            ->assertJsonPath('data.email_verified', true);

        Http::assertNothingSent();
    }
}
