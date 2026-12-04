<?php

namespace App\Console\Commands;

use App\Services\Alerts\BudgetAlertService;
use Illuminate\Console\Command;

class EvaluateBudgetAlerts extends Command
{
    protected $signature = 'alerts:evaluate';

    protected $description = 'Raise budget alerts for every active rule (idempotent per month)';

    public function handle(BudgetAlertService $svc): int
    {
        $this->info('New alerts: '.count($svc->evaluate()));

        return self::SUCCESS;
    }
}
