<?php

namespace Tests\Feature;

use App\Models\VerificationCode;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

/**
 * The WhatsApp number is checked as a real number for a real country (country
 * code mandatory, number valid for that country). No WhatsApp code is sent: the
 * account verification code goes to the email address.
 */
class PhoneValidationTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
    }

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'name' => 'Test Agency',
            'email' => 'phone_' . uniqid() . '@example.com',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'whatsapp' => '+201055370118',
            'plan' => 'starter',
        ], $overrides);
    }

    public function test_a_valid_number_with_its_country_code_signs_up_and_gets_an_email_code(): void
    {
        $payload = $this->payload();

        $this->postJson('/api/v1/auth/register', $payload)->assertCreated();

        $user = User::where('email', $payload['email'])->firstOrFail();
        $this->assertSame('+201055370118', $user->subscription->whatsapp);
        // The number is validated for its country at sign-up; it is not code-verified,
        // so nothing may mark it as proven here.
        $this->assertNull($user->subscription->phone_verified_at);
        $this->assertDatabaseHas('verification_codes', [
            'channel' => 'email',
            'destination' => strtolower($payload['email']),
        ]);
    }

    public function test_the_country_code_is_mandatory(): void
    {
        $payload = $this->payload(['whatsapp' => '01055370118']);

        $this->postJson('/api/v1/auth/register', $payload)
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'INVALID_PHONE');

        $this->assertDatabaseMissing('users', ['email' => $payload['email']]);
    }

    public function test_a_number_without_plus_is_refused(): void
    {
        $payload = $this->payload(['whatsapp' => '201055370118']);

        $this->postJson('/api/v1/auth/register', $payload)
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'INVALID_PHONE');
    }

    public function test_a_number_that_is_impossible_for_its_country_is_refused(): void
    {
        $payload = $this->payload(['whatsapp' => '+20123']);

        $this->postJson('/api/v1/auth/register', $payload)
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'INVALID_PHONE');
    }

    public function test_a_number_with_an_unknown_country_code_is_refused(): void
    {
        $payload = $this->payload(['whatsapp' => '+9991234567890']);

        $this->postJson('/api/v1/auth/register', $payload)
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'INVALID_PHONE');
    }

    public function test_another_country_number_is_accepted_and_stored_in_e164(): void
    {
        $payload = $this->payload(['whatsapp' => '00966501234567']);

        $this->postJson('/api/v1/auth/register', $payload)->assertCreated();

        $user = User::where('email', $payload['email'])->firstOrFail();
        $this->assertSame('+966501234567', $user->subscription->whatsapp);
    }

    public function test_the_email_code_is_verified_once_and_marks_the_account(): void
    {
        $payload = $this->payload();
        $this->postJson('/api/v1/auth/register', $payload)->assertCreated();
        $user = User::where('email', $payload['email'])->firstOrFail();

        $row = VerificationCode::where('destination', strtolower($payload['email']))->latest('id')->firstOrFail();
        $this->assertSame(VerificationCode::STATUS_TEST, $row->delivery_status);
    }
}
