<?php

namespace Tests\Feature;

use Tests\TestCase;

/**
 * Who the API answers from a browser: the two Cloudflare Pages bases with their preview
 * aliases, localhost only on a local environment, and silence for anything else.
 */
class CorsAllowlistTest extends TestCase
{
    private function applyConfig(string $appEnv): void
    {
        putenv("APP_ENV={$appEnv}");
        $this->app['config']->set('cors', require base_path('config/cors.php'));
    }

    protected function tearDown(): void
    {
        putenv('APP_ENV');
        parent::tearDown();
    }

    private function origin(string $origin): ?string
    {
        return $this->withHeader('Origin', $origin)->getJson('/api/v1/plans')
            ->headers->get('Access-Control-Allow-Origin');
    }

    public function test_the_production_bases_and_their_preview_aliases_are_allowed(): void
    {
        $this->applyConfig('production');

        $this->assertSame('https://qarrarat.pages.dev', $this->origin('https://qarrarat.pages.dev'));
        $this->assertSame('https://qarrarat-admin.pages.dev', $this->origin('https://qarrarat-admin.pages.dev'));
        $this->assertSame(
            'https://fix-demo-polish-20261206.qarrarat.pages.dev',
            $this->origin('https://fix-demo-polish-20261206.qarrarat.pages.dev')
        );
        $this->assertSame(
            'https://review-auth-identity.qarrarat.pages.dev',
            $this->origin('https://review-auth-identity.qarrarat.pages.dev')
        );
    }

    public function test_anything_else_gets_no_cors_answer(): void
    {
        $this->applyConfig('production');

        $this->assertNull($this->origin('https://evil.example'));
        // A look-alike domain that merely contains the base is not a suffix match.
        $this->assertNull($this->origin('https://qarrarat.pages.dev.evil.example'));
        $this->assertNull($this->origin('http://qarrarat.pages.dev'));
        $this->assertNull($this->origin('https://qarrarat-admin.pages.dev.attacker.test'));
    }

    public function test_localhost_is_listed_only_for_a_local_environment(): void
    {
        // The config file is the thing under test here: the CORS service is resolved once
        // per boot, so changing APP_ENV mid-test would not re-read it.
        $withEnv = function (string $env): array {
            $previous = [$_ENV['APP_ENV'] ?? null, $_SERVER['APP_ENV'] ?? null];
            $_ENV['APP_ENV'] = $_SERVER['APP_ENV'] = $env;
            $config = require base_path('config/cors.php');
            [$_ENV['APP_ENV'], $_SERVER['APP_ENV']] = $previous;

            return $config;
        };

        $this->assertSame([], $withEnv('production')['allowed_origins']);
        $this->assertContains('http://localhost:4200', $withEnv('local')['allowed_origins']);
    }
}
