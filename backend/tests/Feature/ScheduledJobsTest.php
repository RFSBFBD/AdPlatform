<?php

namespace Tests\Feature;

use App\Services\Ops\ScheduledJobRunner;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/**
 * The external scheduler is the only thing that runs the scheduled work on the
 * deployed host, so the route's guard and the runner's gating both matter: a
 * missing guard exposes arbitrary command execution, and a broken gate either
 * never runs a job or runs it on every call.
 */
class ScheduledJobsTest extends TestCase
{
    use DatabaseTransactions;

    public function test_the_cron_routes_are_hidden_without_the_exact_token(): void
    {
        putenv('CRON_TOKEN');
        $this->postJson('/api/v1/internal/cron/run')->assertStatus(404);

        putenv('CRON_TOKEN='.str_repeat('b', 40));
        $_ENV['CRON_TOKEN'] = str_repeat('b', 40);
        $this->postJson('/api/v1/internal/cron/run', [], ['Authorization' => 'Bearer wrong'])->assertStatus(404);

        // Everything is marked as already run, so the call reports without executing work.
        foreach (array_keys(ScheduledJobRunner::JOBS) as $command) {
            Cache::put('scheduled-job:'.$command, 'prefilled', now()->addMinutes(10));
        }

        $this->postJson('/api/v1/internal/cron/run', [], ['Authorization' => 'Bearer '.str_repeat('b', 40)])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('ran', [])
            ->assertJsonCount(count(ScheduledJobRunner::JOBS), 'skipped');

        putenv('CRON_TOKEN');
        unset($_ENV['CRON_TOKEN']);
    }

    public function test_a_job_runs_once_and_then_waits_out_its_interval(): void
    {
        // A harmless built-in command stands in for the real schedule.
        $runner = new ScheduledJobRunner(['inspire' => 55]);

        $first = $runner->runDue();
        $this->assertTrue($first['ok']);
        $this->assertCount(1, $first['ran']);
        $this->assertSame('inspire', $first['ran'][0]['command']);
        $this->assertSame(0, $first['ran'][0]['exit']);

        $second = $runner->runDue();
        $this->assertSame([], $second['ran']);
        $this->assertSame(['inspire'], $second['skipped']);
    }

    public function test_a_failing_job_is_retried_on_the_next_call(): void
    {
        $runner = new ScheduledJobRunner(['no-such-command' => 55]);

        $first = $runner->runDue();
        $this->assertFalse($first['ok']);
        $this->assertNotSame(0, $first['ran'][0]['exit']);

        // Its slot is released, so the next tick tries again instead of waiting an hour.
        $second = $runner->runDue();
        $this->assertCount(1, $second['ran']);
        $this->assertSame([], $second['skipped']);
    }
}
