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
 *
 * Command output never leaves this class. The caller is a public workflow log, and
 * these commands print account names and sync details; what is reported instead is
 * the exit code, the duration, and a summary built from a fixed whitelist below.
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
     * The only things that may leave the server: a count, or a flag for one known
     * phrase. Anything a command prints that is not matched here stays here.
     *
     * @var array<string, array<string, array{0: string, 1: 'int'|'bool'}>>
     */
    private const SUMMARIES = [
        'alerts:evaluate' => [
            'new_alerts' => ['/New alerts:\s*(\d+)/', 'int'],
            'reports_ready' => ['/Reports ready:\s*(\d+)/', 'int'],
        ],
        'trials:expire' => [
            'expired' => ['/Expired\s+(\d+)\s+trial/', 'int'],
        ],
        'mail:check-token' => [
            'token_valid' => ['/Gmail token is valid\./', 'bool'],
            'not_configured' => ['/not configured/', 'bool'],
            'check_failed' => ['/check failed/', 'bool'],
        ],
        'adplatform:sync-all --type=incremental' => [
            'accounts' => ['/Found\s+(\d+)\s+active connected accounts/', 'int'],
            'dispatched' => ['/All synchronization jobs dispatched successfully\./', 'bool'],
        ],
        'site-events:prune' => [
            'deleted' => ['/Deleted\s+(\d+)\s+old site events/', 'int'],
        ],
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
            $summary = [];

            try {
                $exit = Artisan::call($command);
                $summary = $this->summarise($command, Artisan::output());
            } catch (Throwable $e) {
                report($e);
                $exit = 1;
                $error = class_basename($e);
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
                'summary' => $summary,
                // The exception class only: a message can carry a host, a path or a payload.
                'error' => $error,
            ];
        }

        return ['ok' => $ok, 'ran' => $ran, 'skipped' => $skipped];
    }

    /**
     * @return array<string, int|bool>
     */
    private function summarise(string $command, string $output): array
    {
        $summary = [];

        foreach (self::SUMMARIES[$command] ?? [] as $field => [$pattern, $type]) {
            if (preg_match($pattern, $output, $matches) !== 1) {
                continue;
            }

            $summary[$field] = $type === 'int' ? (int) $matches[1] : true;
        }

        return $summary;
    }
}
