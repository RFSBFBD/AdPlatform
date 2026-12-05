<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use RuntimeException;
use Tests\TestCase;

/**
 * The Gmail API mailer is the transport that works on Render (HTTPS only, SMTP ports
 * blocked). These tests keep it honest without any Google credentials: the token
 * exchange and the send call are both faked.
 */
class GmailApiMailerTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
        Mail::forgetMailers();

        config(['mail.mailers.gmail-api' => [
            'transport' => 'gmail-api',
            'client_id' => 'test-client-id',
            'client_secret' => 'test-client-secret',
            'refresh_token' => 'test-refresh-token',
            'timeout' => 10,
        ]]);
    }

    public function test_it_refreshes_a_token_and_sends_the_message_through_the_gmail_api(): void
    {
        Http::fake([
            'oauth2.googleapis.com/*' => Http::response(['access_token' => 'ya29.test', 'expires_in' => 3599]),
            'gmail.googleapis.com/*' => Http::response(['id' => 'msg-1', 'threadId' => 'thread-1']),
        ]);

        Mail::mailer('gmail-api')->raw('رمز التحقق 123456', function ($message) {
            $message->to('person@example.com')->subject('Qarrarat verification code');
        });

        Http::assertSent(fn ($request) => str_contains($request->url(), 'oauth2.googleapis.com/token')
            && $request['grant_type'] === 'refresh_token'
            && $request['client_id'] === 'test-client-id');

        Http::assertSent(function ($request) {
            if (! str_contains($request->url(), 'messages/send')) {
                return false;
            }
            $raw = base64_decode(strtr((string) $request['raw'], '-_', '+/'));

            return str_contains($raw, 'person@example.com') && str_contains($raw, 'Qarrarat verification code');
        });
    }

    public function test_a_refresh_failure_is_reported_and_nothing_is_sent(): void
    {
        Http::fake([
            'oauth2.googleapis.com/*' => Http::response(['error' => 'invalid_grant'], 400),
            'gmail.googleapis.com/*' => Http::response(['id' => 'should-not-be-used']),
        ]);

        $this->expectException(RuntimeException::class);

        try {
            Mail::mailer('gmail-api')->raw('body', fn ($m) => $m->to('person@example.com')->subject('x'));
        } finally {
            Http::assertNotSent(fn ($request) => str_contains($request->url(), 'messages/send'));
        }
    }

    public function test_a_failed_send_raises_instead_of_reporting_success(): void
    {
        Http::fake([
            'oauth2.googleapis.com/*' => Http::response(['access_token' => 'ya29.test']),
            'gmail.googleapis.com/*' => Http::response(['error' => ['message' => 'quota exceeded']], 429),
        ]);

        $this->expectException(RuntimeException::class);
        Mail::mailer('gmail-api')->raw('body', fn ($m) => $m->to('person@example.com')->subject('x'));
    }

    public function test_the_transport_is_registered_and_the_default_mailer_stays_log_without_credentials(): void
    {
        $this->assertSame('gmail-api', config('mail.mailers.gmail-api.transport'));
        $this->assertNotSame('gmail-api', config('mail.default'));
    }
}
