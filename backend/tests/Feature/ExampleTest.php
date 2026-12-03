<?php

namespace Tests\Feature;

// use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExampleTest extends TestCase
{
    /**
     * A basic test example.
     */
    public function test_the_api_health_endpoint_returns_a_successful_response(): void
    {
        // This backend is API-only (no web root); the public health endpoint is
        // the smoke check that the application booted correctly.
        $response = $this->get('/api/v1/health');

        $response->assertStatus(200);
    }
}
