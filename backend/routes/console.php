<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Incremental sync runs every 3 hours across active accounts
Schedule::command('adplatform:sync-all --type=incremental')
    ->everyThreeHours()
    ->withoutOverlapping(60)
    ->runInBackground();

// Landing analytics retention (events older than platform.tracking_retention_days are deleted)
Schedule::command('site-events:prune')->daily();

// Budget alerts (month-to-date spend against each client's monthly cap)
Schedule::command('alerts:evaluate')->hourly()->withoutOverlapping(30);

Schedule::command('trials:expire')->hourly()->withoutOverlapping(30);
