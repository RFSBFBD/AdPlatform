<?php

namespace App\Services\Alerts;

use App\Models\ReportSchedule;
use Illuminate\Support\Carbon;

/** Marks due schedules as "report ready" (an in-app notice). Nothing is sent outside the platform. */
class ReportScheduleService
{
    public static function nextRun(string $frequency, Carbon $from): Carbon
    {
        return $frequency === 'monthly' ? $from->copy()->addMonthNoOverflow() : $from->copy()->addWeek();
    }

    /** @return int number of schedules that became ready */
    public function runDue(?Carbon $now = null): int
    {
        $now ??= now();
        $n = 0;
        foreach (ReportSchedule::where('active', true)->where('next_run_at', '<=', $now)->get() as $s) {
            // advance past any missed periods so one catch-up yields one notice
            $next = self::nextRun($s->frequency, $s->next_run_at);
            while ($next <= $now) {
                $next = self::nextRun($s->frequency, $next);
            }
            $s->forceFill(['ready_at' => $now, 'next_run_at' => $next])->save();
            $n++;
        }

        return $n;
    }
}
