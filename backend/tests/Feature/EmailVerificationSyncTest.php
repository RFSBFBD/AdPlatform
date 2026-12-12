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

    /**
     * The two calls Firebase is actually asked, shaped exactly as Google documents.
     *
     * accounts:signInWithPassword answers with no verified flag at all: its body is
     * kind, localId, email, displayName, idToken, registered, profilePicture, the
     * oauth fields, refreshToken, expiresIn and the mfa fields, and nothing else.
     * https://cloud.google.com/identity-platform/docs/reference/rest/v1/accounts/signInWithPassword
     *
     * The flag lives on the account record accounts:lookup returns.
     * https://cloud.google.com/identity-platform/docs/reference/rest/v1/UserInfo
     *
     * Both shapes below were checked against that reference, not recalled. A fake
     * that puts a top-level `emailVerified` on the sign-in answer is what let the
     * first version of this sync pass here and read false in production.
     */
    private function fakeFirebase(bool $verified): void
    {
        Http::fake([
            'identitytoolkit.googleapis.com/v1/accounts:signInWithPassword*' => Http::response([
                'kind' => 'identitytoolkit#VerifyPasswordResponse',
                'localId' => 'mirror-user',
                'email' => 'unverified@example.com',
                'idToken' => 'mirror-token',
                'registered' => true,
                'refreshToken' => 'mirror-refresh-token',
                'expiresIn' => '3600',
            ]),
            'identitytoolkit.googleapis.com/v1/accounts:lookup*' => Http::response([
                'kind' => 'identitytoolkit#GetAccountInfoResponse',
                'users' => [[
                    'localId' => 'mirror-user',
                    'email' => 'unverified@example.com',
                    'emailVerified' => $verified,
                ]],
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

    public function test_a_refused_lookup_leaves_the_address_unproven_instead_of_failing_the_page(): void
    {
        $user = $this->unverifiedPendingUser();

        Http::fake([
            'identitytoolkit.googleapis.com/v1/accounts:signInWithPassword*' => Http::response([
                'idToken' => 'mirror-token',
            ]),
            'identitytoolkit.googleapis.com/v1/accounts:lookup*' => Http::response(
                ['error' => ['message' => 'INSUFFICIENT_PERMISSION']],
                401,
            ),
        ]);

        Sanctum::actingAs($user, ['account-status']);

        $this->getJson('/api/v1/auth/status')
            ->assertOk()
            ->assertJsonPath('data.email_verified', false);

        $this->assertNull($user->fresh()->email_verified_at);
    }

    public function test_a_verified_flag_on_the_sign_in_answer_is_never_trusted(): void
    {
        $user = $this->unverifiedPendingUser();

        // The shape this fix first shipped with: a top-level emailVerified that the
        // real sign-in answer never contains. It must not open an account by itself.
        Http::fake([
            'identitytoolkit.googleapis.com/v1/accounts:signInWithPassword*' => Http::response([
                'idToken' => 'mirror-token',
                'emailVerified' => true,
            ]),
            'identitytoolkit.googleapis.com/v1/accounts:lookup*' => Http::response([
                'users' => [['localId' => 'mirror-user', 'emailVerified' => false]],
            ]),
        ]);

        Sanctum::actingAs($user, ['account-status']);

        $this->getJson('/api/v1/auth/status')
            ->assertOk()
            ->assertJsonPath('data.email_verified', false);

        $this->assertNull($user->fresh()->email_verified_at);
    }
}
