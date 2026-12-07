<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

/**
 * Every rate-limited surface keeps its own counter.
 *
 * The numeric middleware `throttle:30,1` keys its counter on the caller alone, so
 * all the routes that used it drew from one bucket: five calls to a rarely used
 * endpoint made an unrelated one answer 429. These tests pin the separation: a
 * surface can spend its whole budget without touching anyone else's, and each
 * surface still enforces its own limit.
 */
class PublicThrottleBucketsTest extends TestCase
{
    use DatabaseTransactions;

    private function portalToken(string $fill = 'a'): string
    {
        return str_repeat($fill, 48);
    }

    public function test_a_spent_budget_on_one_surface_leaves_the_others_alone(): void
    {
        // plans-catalog allows 30 a minute; the thirty-first is refused.
        for ($i = 0; $i < 30; $i++) {
            $this->getJson('/api/v1/plans/discount/SPRING10')->assertOk();
        }
        $this->getJson('/api/v1/plans/discount/SPRING10')->assertStatus(429);

        // The other public surfaces still have their own budget.
        $this->postJson('/api/v1/suggestions', ['message' => 'Please add a weekly digest email.'])->assertCreated();
        $this->getJson('/api/v1/portal/'.$this->portalToken())->assertNotFound();
        $this->getJson('/api/v1/team/invitations/'.$this->portalToken())->assertNotFound();
    }

    public function test_each_surface_still_enforces_its_own_limit(): void
    {
        // forgot-password is capped per address (three in ten minutes) as well as
        // per IP (six a minute), so one address cannot be flooded from many IPs.
        for ($i = 0; $i < 3; $i++) {
            $this->postJson('/api/v1/auth/forgot-password', ['email' => 'nobody@example.test'])->assertOk();
        }
        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'nobody@example.test'])->assertStatus(429);

        // Another address still has its own budget.
        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'someone.else@example.test'])->assertOk();

        // Registration has its own budget, so it is not spent by the reset form.
        $this->postJson('/api/v1/auth/register', [])->assertStatus(422);
    }

    public function test_a_tight_approval_budget_is_not_shared_with_portal_reads(): void
    {
        for ($i = 0; $i < 20; $i++) {
            $this->postJson('/api/v1/portal/'.$this->portalToken('b').'/approvals/1/approve')->assertNotFound();
        }
        $this->postJson('/api/v1/portal/'.$this->portalToken('b').'/approvals/1/approve')->assertStatus(429);

        // Reading the portal is a separate, larger budget.
        $this->getJson('/api/v1/portal/'.$this->portalToken('b'))->assertNotFound();
    }
}
