<?php

namespace Tests\Feature;

use App\Models\VerificationCode;
use App\Services\Auth\VerificationCodeService;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

/**
 * A verification code that travels back in an API response is a public code: whoever
 * asks for a code can read it and confirm someone else's address. The service returns
 * it only when the operator turned the test flag on, and never when the app runs as
 * production. Both halves of that rule are pinned here, so a future change that widens
 * either one fails the suite instead of quietly showing the code to real people.
 */
class VerificationTestCodeExposureTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
        // The log mailer is what a machine without a mail transport has: nothing leaves the app.
        config(['mail.default' => 'log']);
    }

    private function sendCode(): array
    {
        return app(VerificationCodeService::class)->send(
            'exposure@probe.test',
            VerificationCodeService::PURPOSE_SIGNUP,
            '127.0.0.1'
        );
    }

    public function test_the_code_is_not_returned_when_the_flag_is_off(): void
    {
        config(['platform.show_test_verification_code' => false]);

        $delivery = $this->sendCode();

        $this->assertNull($delivery['test_code']);
        $this->assertSame(VerificationCode::STATUS_FAILED, $delivery['delivery']);
        $this->assertNotNull($delivery['error']);
    }

    public function test_the_code_is_not_returned_when_the_flag_is_unset(): void
    {
        config(['platform.show_test_verification_code' => null]);

        $delivery = $this->sendCode();

        $this->assertNull($delivery['test_code']);
        $this->assertSame(VerificationCode::STATUS_FAILED, $delivery['delivery']);
    }

    public function test_the_code_comes_back_only_when_the_flag_is_on(): void
    {
        config(['platform.show_test_verification_code' => true]);

        $delivery = $this->sendCode();

        $this->assertIsString($delivery['test_code']);
        $this->assertMatchesRegularExpression('/^\d{6}$/', (string) $delivery['test_code']);
        $this->assertSame(VerificationCode::STATUS_TEST, $delivery['delivery']);
    }

    public function test_the_code_never_comes_back_on_production_even_with_the_flag_on(): void
    {
        config(['platform.show_test_verification_code' => true]);
        $this->app['env'] = 'production';

        $delivery = $this->sendCode();

        $this->assertNull($delivery['test_code']);
        $this->assertSame(VerificationCode::STATUS_FAILED, $delivery['delivery']);
        $this->assertArrayNotHasKey('test_code', array_filter($delivery, fn ($v) => $v !== null));
    }
}
