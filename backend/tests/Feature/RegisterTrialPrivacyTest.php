<?php

namespace Tests\Feature;

use App\Models\TrialClaim;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Mail;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * A refused free trial must not say why it was refused.
 *
 * The sign-up response used to name the signal that matched ("This WhatsApp number
 * already used a trial", "This company email domain already used a trial"), which
 * turned an anonymous form into a way to ask whether a phone number or a company
 * domain already had a trial. Every refusal now answers like any other sign-up that
 * has to wait for activation, and the reasons stay in the trial ledger for the owner.
 */
class RegisterTrialPrivacyTest extends TestCase
{
    use DatabaseTransactions;

    private const NEUTRAL = 'The account was created and will stay pending until it is activated.';

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
        Mail::fake();
    }

    private function signUp(string $email, string $phone, string $website): TestResponse
    {
        return $this->postJson('/api/v1/auth/register', [
            'name' => 'Probe Company',
            'email' => $email,
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'whatsapp' => $phone,
            'plan' => 'trial',
            'website' => $website,
        ]);
    }

    public function test_a_refused_trial_answers_like_any_pending_signup(): void
    {
        $this->signUp('first@probe-a.test', '+201111111111', 'probe-a.test')->assertCreated();

        $refused = $this->signUp('second@probe-b.test', '+201111111111', 'probe-b.test');

        $refused->assertCreated();
        $this->assertSame(self::NEUTRAL, $refused->json('message'));
        $this->assertSame([], $refused->json('trial_reasons'));
        $this->assertStringNotContainsString('already used a trial', (string) $refused->getContent());
    }

    public function test_every_refusal_looks_the_same_whatever_matched(): void
    {
        $this->signUp('first@probe-c.test', '+201011111111', 'probe-c.test')->assertCreated();

        // One refusal matched on the phone number, the other on the company domain.
        $byPhone = $this->signUp('second@probe-d.test', '+201011111111', 'probe-d.test');
        $byDomain = $this->signUp('third@probe-c.test', '+201211111111', 'probe-d.test');

        $byPhone->assertCreated();
        $byDomain->assertCreated();
        $this->assertSame($byPhone->json(), $byDomain->json(), 'a refusal must not differ by the signal that matched');
    }

    public function test_the_reasons_are_kept_for_the_owner(): void
    {
        $this->signUp('owner-a@probe-e.test', '+201511111111', 'probe-e.test')->assertCreated();
        $this->signUp('owner-b@probe-f.test', '+201511111111', 'probe-f.test')->assertCreated();

        $refused = TrialClaim::where('email', 'owner-b@probe-f.test')->latest('id')->first();

        $this->assertNotNull($refused, 'the refused attempt is recorded for the admin panel');
        $this->assertSame(TrialClaim::OUTCOME_REJECTED, $refused->outcome);
        $this->assertSame(TrialClaim::REASON_SAME_PHONE, $refused->reason);
    }

    public function test_a_granted_trial_still_asks_for_the_email_code(): void
    {
        $granted = $this->signUp('granted@probe-g.test', '+201011111111', 'probe-g.test');

        $granted->assertCreated();
        $this->assertTrue($granted->json('trial_started'));
        $this->assertStringContainsString('Confirm the code', (string) $granted->json('message'));
    }
}
