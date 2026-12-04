<?php

namespace Tests\Feature;

use Tests\TestCase;
use Illuminate\Foundation\Testing\RefreshDatabase;

class ApiLocaleTest extends TestCase
{
    use RefreshDatabase;

    private function bad(array $headers = [])
    {
        return $this->withHeaders($headers)->postJson('/api/v1/auth/login', ['email' => 'nobody@example.com', 'password' => 'wrong-pass-123']);
    }

    public function test_english_is_default(): void
    {
        $this->assertSame('The provided credentials do not match our records.', $this->bad()->json('error.message'));
    }

    public function test_arabic_when_requested(): void
    {
        $this->assertSame('بيانات الدخول غير مطابقة لسجلاتنا.', $this->bad(['Accept-Language' => 'ar'])->json('error.message'));
    }

    public function test_validation_errors_follow_language(): void
    {
        $r = $this->withHeaders(['Accept-Language' => 'ar'])->postJson('/api/v1/auth/login', []);
        $r->assertStatus(422);
        $this->assertStringContainsString('مطلوب', json_encode($r->json(), JSON_UNESCAPED_UNICODE));
    }
}
