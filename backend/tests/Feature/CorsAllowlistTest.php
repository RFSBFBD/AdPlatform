<?php

namespace Tests\Feature;

use Tests\TestCase;

/**
 * The API's browser allowlist. An unset list keeps the old permissive behaviour; a set
 * list must answer the allowed origin and stay silent for any other.
 */
class CorsAllowlistTest extends TestCase
{
    public function test_without_a_configured_list_every_origin_is_answered_as_before(): void
    {
        putenv('CORS_ALLOWED_ORIGINS');
        $this->refreshCorsConfig();

        $response = $this->withHeader('Origin', 'https://somewhere.example')
            ->getJson('/api/v1/plans');

        $this->assertSame('*', $response->headers->get('Access-Control-Allow-Origin'));
    }

    public function test_a_configured_list_answers_only_the_listed_origins(): void
    {
        putenv('CORS_ALLOWED_ORIGINS=https://qarrarat.pages.dev,https://qarrarat.vercel.app');
        $this->refreshCorsConfig();

        $allowed = $this->withHeader('Origin', 'https://qarrarat.pages.dev')->getJson('/api/v1/plans');
        $this->assertSame('https://qarrarat.pages.dev', $allowed->headers->get('Access-Control-Allow-Origin'));

        $foreign = $this->withHeader('Origin', 'https://evil.example')->getJson('/api/v1/plans');
        $this->assertNull($foreign->headers->get('Access-Control-Allow-Origin'));

        putenv('CORS_ALLOWED_ORIGINS');
    }

    private function refreshCorsConfig(): void
    {
        // The config file is read once per boot; re-evaluate it with the env in place.
        $this->app['config']->set('cors', require base_path('config/cors.php'));
    }
}
