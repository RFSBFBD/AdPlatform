<?php

namespace Tests\Feature;

use Tests\TestCase;

/**
 * Every API answer carries the security headers. The API returns JSON only, so the
 * content policy is the strictest one: nothing to load, nothing to frame.
 */
class SecurityHeadersTest extends TestCase
{
    public function test_an_api_answer_carries_the_headers(): void
    {
        $response = $this->getJson('/api/v1/plans');

        $response->assertHeader('X-Content-Type-Options', 'nosniff');
        $response->assertHeader('X-Frame-Options', 'DENY');
        $response->assertHeader('Referrer-Policy', 'no-referrer');
        $response->assertHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');

        $csp = (string) $response->headers->get('Content-Security-Policy');
        $this->assertStringContainsString("default-src 'none'", $csp);
        $this->assertStringContainsString("frame-ancestors 'none'", $csp);
    }

    public function test_hsts_is_sent_only_over_https(): void
    {
        $middleware = new \App\Http\Middleware\SecurityHeaders();
        $next = fn () => response()->json(['ok' => true]);

        $plain = $middleware->handle(\Illuminate\Http\Request::create('http://api.test/api/v1/plans', 'GET'), $next);
        $this->assertNull($plain->headers->get('Strict-Transport-Security'));

        $secure = $middleware->handle(\Illuminate\Http\Request::create('https://api.test/api/v1/plans', 'GET'), $next);
        $this->assertSame('max-age=31536000; includeSubDomains', $secure->headers->get('Strict-Transport-Security'));
    }

    public function test_the_headers_also_cover_an_unauthenticated_error_answer(): void
    {
        $response = $this->getJson('/api/v1/auth/me');

        $response->assertStatus(401);
        $response->assertHeader('X-Content-Type-Options', 'nosniff');
        $response->assertHeader('X-Frame-Options', 'DENY');
    }
}
