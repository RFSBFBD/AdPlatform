<?php

namespace App\Console\Commands;

use App\Http\Controllers\Api\V1\SiteTrackingController;
use Illuminate\Console\Command;

class PruneSiteEvents extends Command
{
    protected $signature = 'site-events:prune';
    protected $description = 'Delete landing analytics events older than the retention period';

    public function handle(): int
    {
        $this->info('Deleted '.SiteTrackingController::prune().' old site events.');

        return self::SUCCESS;
    }
}
