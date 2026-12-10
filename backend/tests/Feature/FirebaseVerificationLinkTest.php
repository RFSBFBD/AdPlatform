<?php

namespace Tests\Feature;

use App\Mail\VerificationCodeMail;
use App\Models\User;
use App\Services\Auth\FirebaseAuthClient;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Email verification as a Firebase link instead of a six-digit code.
 *
 * Firebase only mails a verification link for an account it can authenticate, so
 * the app mirrors the user into Firebase with a derived password, signs that
 * mirror in, and asks Firebase to send the link. The link comes back to a page on
 * the product site, never to the API host, and the app's own mailer stays as the
 * fallback so a provider outage cannot leave someone unable to confirm an address.
 */
class FirebaseVerificationLinkTest extends TestCase
{
    use RefreshDatabase;

    private const SITE = 'https://qarrarat.pages.dev';

    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();

        config([
            'services.firebase.api_key' => 'test-web-api-key',
            'services.firebase.base_url' => 'https://identitytoolkit.googleapis.com/v1',
            'services.firebase.driver' => 'firebase',
            'services.firebase.continue_url' => self::SITE.'/reset-password',
            'services.firebase.verify_continue_url' => self::SITE.'/verify-email',
        ]);

        Mail::fake();
    }

    /** The three calls Firebase needs, answered in order. */
    private function fakeFirebase(): void
    {
        Http::fake([
            'identitytoolkit.googleapis.com/v1/accounts:signUp*' => Http::response(['idToken' => 'signup-token']),
            'identitytoolkit.googleapis.com/v1/accounts:signInWithPassword*' => Http::response(['idToken' => 'mirror-token']),
            'identitytoolkit.googleapis.com/v1/accounts:sendOobCode*' => Http::response(['email' => 'user@example.com']),
            'identitytoolkit.googleapis.com/v1/accounts:update*' => Http::response(['email' => 'user@example.com', 'emailVerified' => true]),
        ]);
    }

    public function test_the_verification_message_is_a_link_that_returns_to_the_site(): void
    {
        $this->fakeFirebase();

        (new FirebaseAuthClient())->sendEmailVerification('user@example.com');

        Http::assertSent(function ($request) {
            $body = $request->data();

            return str_contains($request->url(), 'accounts:signInWithPassword')
                && $body['email'] === 'user@example.com';
        });

        Http::assertSent(function ($request) {
            $body = $request->data();

            return str_contains($request->url(), 'accounts:sendOobCode')
                && $body['requestType'] === 'VERIFY_EMAIL'
                && $body['idToken'] === 'mirror-token'
                && $body['continueUrl'] === self::SITE.'/verify-email'
                && $request->header('X-Firebase-Locale') === ['ar'];
        });
    }

    public function test_the_mirror_password_is_derived_and_never_random(): void
    {
        $this->fakeFirebase();

        (new FirebaseAuthClient())->ensureUser('User@Example.com');
        (new FirebaseAuthClient())->ensureUser('user@example.com');

        $passwords = [];

        Http::assertSent(function ($request) use (&$passwords) {
            if (str_contains($request->url(), 'accounts:signUp')) {
                $passwords[] = $request->data()['password'];
            }

            return true;
        });

        $this->assertCount(2, $passwords);
        $this->assertSame($passwords[0], $passwords[1]);
        $this->assertStringStartsWith('mirror-', $passwords[0]);
    }

    public function test_the_send_endpoint_reports_a_link_instead_of_a_code(): void
    {
        $this->fakeFirebase();

        $user = User::factory()->unverified()->create(['email' => 'user@example.com']);
        Sanctum::actingAs($user);

        $response = $this->postJson('/api/v1/auth/verification/email/send');

        $response->assertOk()
            ->assertJsonPath('data.delivery', 'sent')
            ->assertJsonPath('data.provider', 'firebase-link');

        // The response keeps its shape; the code itself must never ride along with a link.
        $this->assertNull($response->json('data.test_code'));
        Mail::assertNothingSent();
    }

    public function test_a_provider_failure_falls_back_to_the_app_mailer(): void
    {
        Http::fake([
            'identitytoolkit.googleapis.com/v1/accounts:signUp*' => Http::response(
                ['error' => ['message' => FirebaseAuthClient::ERROR_EMAIL_EXISTS]],
                400
            ),
            // The mirrored account exists from an older random password, so it cannot
            // be signed in with the derived one. The person still gets a code.
            'identitytoolkit.googleapis.com/v1/accounts:signInWithPassword*' => Http::response(
                ['error' => ['message' => FirebaseAuthClient::ERROR_INVALID_PASSWORD]],
                400
            ),
        ]);

        // The suite runs with the array mailer, which keeps the flow closed by
        // design. A real transport is what the fallback has to reach.
        config(['mail.default' => 'smtp']);

        $user = User::factory()->unverified()->create(['email' => 'user@example.com']);
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/auth/verification/email/send')
            ->assertOk()
            ->assertJsonPath('data.delivery', 'sent')
            ->assertJsonPath('data.provider', 'smtp');

        Mail::assertSent(VerificationCodeMail::class);
    }

    public function test_the_verification_link_confirms_the_address(): void
    {
        $this->fakeFirebase();

        $user = User::factory()->unverified()->create(['email' => 'user@example.com']);

        $this->postJson('/api/v1/auth/firebase/verify', ['oobCode' => 'verify-code'])
            ->assertOk();

        Http::assertSent(fn ($request) => str_contains($request->url(), 'accounts:update')
            && $request->data()['oobCode'] === 'verify-code');

        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_the_continue_url_falls_back_to_the_product_site(): void
    {
        config([
            'services.firebase.verify_continue_url' => '',
            'services.google.frontend_url' => self::SITE,
        ]);

        $this->assertSame(self::SITE.'/verify-email', (new FirebaseAuthClient())->verifyContinueUrl());
    }
}
