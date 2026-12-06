<?php

namespace Tests\Feature;

use App\Models\AdminInboxItem;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/**
 * The reset form must not tell a caller whether an address has an account. The
 * body was already identical; the work behind it was not, and a registered
 * address answered roughly two seconds slower than an unknown one.
 *
 * The mail and the admin inbox row are now registered as terminating callbacks,
 * so the reply is produced first and the work runs once the response is done.
 * The tests drive the HTTP kernel by hand instead of through postJson(), because
 * postJson() terminates the request for us: calling the kernel in two steps is
 * what lets a test see the state between the response and the terminating work.
 */
class PasswordResetTimingTest extends TestCase
{
    use DatabaseTransactions;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
        Mail::fake();
        Notification::fake();
        $this->user = User::create([
            'name' => 'Registered Agency', 'email' => 'reset-probe@example.test',
            'password' => 'Password123!', 'status' => 'active',
        ]);
        $this->user->assignRole('Agency');
    }

    /**
     * @return array{0: Kernel, 1: Request, 2: \Symfony\Component\HttpFoundation\Response}
     */
    private function startForgot(string $email): array
    {
        $kernel = $this->app->make(Kernel::class);
        $request = Request::create(
            '/api/v1/auth/forgot-password',
            'POST',
            [],
            [],
            [],
            ['HTTP_ACCEPT' => 'application/json', 'CONTENT_TYPE' => 'application/json'],
            json_encode(['email' => $email], JSON_THROW_ON_ERROR)
        );

        return [$kernel, $request, $kernel->handle($request)];
    }

    public function test_a_known_address_answers_exactly_like_an_unknown_one(): void
    {
        [$knownKernel, $knownRequest, $known] = $this->startForgot($this->user->email);
        [$unknownKernel, $unknownRequest, $unknown] = $this->startForgot('nobody@example.test');

        $this->assertSame($unknown->getStatusCode(), $known->getStatusCode());
        $this->assertSame($unknown->getContent(), $known->getContent(), 'the two answers must be indistinguishable');

        $knownKernel->terminate($knownRequest, $known);
        $unknownKernel->terminate($unknownRequest, $unknown);
    }

    public function test_the_work_waits_for_the_response_and_then_runs_once(): void
    {
        [$kernel, $request, $response] = $this->startForgot($this->user->email);

        // The response is already built: nothing has been mailed or written yet.
        $this->assertSame(200, $response->getStatusCode());
        $this->assertDatabaseCount('password_reset_tokens', 0);
        $this->assertSame(0, $this->inboxRows());
        Notification::assertNothingSent();
        Mail::assertNothingSent();

        $kernel->terminate($request, $response);

        $this->assertDatabaseHas('password_reset_tokens', ['email' => $this->user->email]);
        $this->assertSame(1, $this->inboxRows(), 'the admin inbox row is written once, not twice');
        Notification::assertSentToTimes($this->user, ResetPassword::class, 1);
    }

    public function test_an_unknown_address_produces_no_work(): void
    {
        [$kernel, $request, $response] = $this->startForgot('nobody@example.test');
        $kernel->terminate($request, $response);

        $this->assertSame(200, $response->getStatusCode());
        $this->assertDatabaseCount('password_reset_tokens', 0);
        $this->assertSame(0, AdminInboxItem::where('email', 'nobody@example.test')->count());
        Notification::assertNothingSent();
        Mail::assertNothingSent();
    }

    private function inboxRows(): int
    {
        return AdminInboxItem::where('email', $this->user->email)
            ->where('type', AdminInboxItem::TYPE_PASSWORD_RESET_REQUEST)
            ->count();
    }
}
