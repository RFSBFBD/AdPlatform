<?php

namespace App\Services\Ops;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Throwable;

/**
 * The Render service runs the web server only, so nothing ever calls
 * `schedule:run`: the incremental sync, trial expiry, budget alerts, mail token
 * check and site-event pruning were all registered and never executed. An
 * external scheduler calls the cron route instead, and this runner decides what
 * is actually due.
 *
 * Each job takes an atomic cache slot, so a retried or overlapping call cannot
 * run it twice. Intervals are deliberately not tied to a clock minute: the
 * external scheduler can be delayed by many minutes, and a job that is only due
 * at minute zero would then never run at all.
 */
class ScheduledJobRunner
{
    /** command => minutes between runs. */
    public const JOBS = [
        'alerts:evaluate' => 55,
        'trials:expire' => 55,
        'mail:check-token' => 55,
        'adplatform:sync-all --type=incremental' => 170,
        'site-events:prune' => 1380,
    ];

    /**
     * @param  array<string, int>  $jobs  command => minutes between runs; the default is
     *                                    the production schedule, injected so a test can
     *                                    exercise the gating without running real work.
     */
    public function __construct(private readonly array $jobs = self::JOBS) {}

    /**
     * Runs every job whose interval has elapsed and reports each outcome.
     *
     * @return array{ok: bool, ran: array<int, array<string, mixed>>, skipped: array<int, string>}
     */
    public function runDue(): array
    {
        $ran = [];
        $skipped = [];
        $ok = true;

        foreach ($this->jobs as $command => $minutes) {
            if (! Cache::add('scheduled-job:'.$command, now()->toIso8601String(), now()->addMinutes($minutes))) {
                $skipped[] = $command;

                continue;
            }

            $started = microtime(true);
            $error = null;

            try {
                $exit = Artisan::call($command);
                $output = trim(Artisan::output());
            } catch (Throwable $e) {
                report($e);
                $exit = 1;
                $output = '';
                $error = $e->getMessage();
            }

            if ($exit !== 0) {
                // A failed job keeps its slot only until the next call, so it is retried
                // on the next tick instead of waiting out the whole interval.
                Cache::forget('scheduled-job:'.$command);
                $ok = false;
            }

            $ran[] = [
                'command' => $command,
                'exit' => $exit,
                'seconds' => round(microtime(true) - $started, 1),
                'output' => mb_substr($output, 0, 2000),
                'error' => $error,
            ];
        }

        return ['ok' => $ok, 'ran' => $ran, 'skipped' => $skipped];
    }
}
