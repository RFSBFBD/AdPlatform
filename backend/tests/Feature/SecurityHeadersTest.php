<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Render terminates TLS and forwards the request over plain HTTP, so HSTS can only be
 * sent when the app trusts the platform's X-Forwarded-Proto header. Without it every API
 * answer silently loses Strict-Transport-Security.
 */
class SecurityHeadersTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_request_forwarded_as_https_gets_hsts(): void
    {
        $this->withHeader('X-Forwarded-Proto', 'https')
            ->getJson('/api/v1/plans/catalog')
            ->assertOk()
            ->assertHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    public function test_a_plain_http_request_does_not_get_hsts(): void
    {
        $this->getJson('/api/v1/plans/catalog')
            ->assertOk()
            ->assertHeaderMissing('Strict-Transport-Security');
    }

    public function test_a_forwarded_client_ip_is_not_trusted_for_rate_limiting(): void
    {
        $this->withHeader('X-Forwarded-For', '203.0.113.9')
            ->getJson('/api/v1/plans/catalog')
            ->assertOk();

        // ResolveClientIp, not the framework, decides the client address; the header above
        // must not become the request's client IP.
        $this->assertNotSame('203.0.113.9', request()->ip());
    }
}
