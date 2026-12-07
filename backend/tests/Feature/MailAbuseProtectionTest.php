<?php

namespace Tests\Feature;

use App\Models\AdminInboxItem;
use App\Services\Mail\MailQuotaGuard;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use RuntimeException;
use Tests\TestCase;

/**
 * Abuse protection around the mail budget: three rate-limit counters on every
 * endpoint that sends mail, a daily quota the transport refuses to exceed, and
 * a captcha on forgot-password. No real provider is called; the Gmail API
 * mailer and Turnstile are both faked.
 */
class MailAbuseProtectionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();
        Mail::forgetMailers();

        config([
            'mail.mailers.gmail-api' => [
                'transport' => 'gmail-api',
                'client_id' => 'test-client-id',
                'client_secret' => 'test-client-secret',
                'refresh_token' => 'test-refresh-token',
                'timeout' => 10,
            ],
            'mail.from.address' => 'no-reply@example.com',
            'mail_guard.captcha.secret' => null,
            'mail_guard.bypass_emails' => [],
        ]);

        Http::fake([
            'oauth2.googleapis.com/*' => Http::response(['access_token' => 'ya29.test', 'expires_in' => 3599]),
            'gmail.googleapis.com/*' => Http::response(['id' => 'msg-1', 'threadId' => 'thread-1']),
        ]);
    }

    private function sendOne(string $to = 'user@example.com'): void
    {
        Mail::mailer('gmail-api')->raw('code 123456', function ($message) use ($to) {
            $message->to($to)->subject('Verification');
        });
    }

    public function test_the_transport_refuses_to_send_once_the_daily_budget_is_spent(): void
    {
        config(['mail_guard.daily_limit' => 2]);

        $this->sendOne();
        $this->sendOne();

        try {
            $this->sendOne();
            $this->fail('A third send should have been refused.');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('budget', $e->getMessage());
        }

        $this->assertSame(2, app(MailQuotaGuard::class)->used());
        $this->assertDatabaseHas('admin_inbox_items', ['type' => AdminInboxItem::TYPE_MAIL_TRANSPORT]);
    }

    public function test_platform_admin_addresses_still_receive_mail_after_the_budget_is_spent(): void
    {
        config([
            'mail_guard.daily_limit' => 1,
            'mail_guard.bypass_emails' => ['admin@example.com'],
        ]);

        $this->sendOne('user@example.com');

        // The budget is spent, but a recovery mail to a platform admin still goes out.
        $this->sendOne('admin@example.com');

        $this->expectException(RuntimeException::class);
        $this->sendOne('another@example.com');
    }

    public function test_forgot_password_is_capped_per_address(): void
    {
        $payload = ['email' => 'person@example.com'];

        for ($i = 0; $i < 3; $i++) {
            $this->postJson('/api/v1/auth/forgot-password', $payload)->assertOk();
        }

        $this->postJson('/api/v1/auth/forgot-password', $payload)->assertStatus(429);
    }

    public function test_forgot_password_is_capped_per_ip_across_different_addresses(): void
    {
        for ($i = 0; $i < 6; $i++) {
            $this->postJson('/api/v1/auth/forgot-password', ['email' => "person{$i}@example.com"])->assertOk();
        }

        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'person7@example.com'])
            ->assertStatus(429);
    }

    public function test_captcha_is_required_on_forgot_password_when_configured(): void
    {
        config(['mail_guard.captcha.secret' => 'turnstile-secret']);

        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'person@example.com'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('captcha');
    }

    public function test_a_valid_captcha_token_lets_the_request_through(): void
    {
        config(['mail_guard.captcha.secret' => 'turnstile-secret']);

        Http::fake([
            'challenges.cloudflare.com/*' => Http::response(['success' => true]),
        ]);

        $this->postJson('/api/v1/auth/forgot-password', [
            'email' => 'person@example.com',
            'cf-turnstile-response' => 'valid-token',
        ])->assertOk();
    }

    public function test_a_rejected_captcha_token_blocks_the_request(): void
    {
        config(['mail_guard.captcha.secret' => 'turnstile-secret']);

        Http::fake([
            'challenges.cloudflare.com/*' => Http::response(['success' => false, 'error-codes' => ['invalid-input-response']]),
        ]);

        $this->postJson('/api/v1/auth/forgot-password', [
            'email' => 'person@example.com',
            'cf-turnstile-response' => 'bad-token',
        ])->assertStatus(422)->assertJsonValidationErrors('captcha');
    }
}
