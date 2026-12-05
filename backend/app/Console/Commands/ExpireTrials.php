<?php

namespace App\Console\Commands;

use App\Models\AgencySubscription;
use App\Models\User;
use Illuminate\Console\Command;

/**
 * Locks every account whose free trial has run out. Login does the same check
 * lazily; this keeps the data clean even for accounts that never come back.
 */
class ExpireTrials extends Command
{
    protected $signature = 'trials:expire';

    protected $description = 'Expire free trials that have ended and lock their accounts';

    public function handle(): int
    {
        $expired = 0;

        AgencySubscription::query()
            ->where('status', 'trial')
            ->whereNotNull('trial_ends_at')
            ->where('trial_ends_at', '<=', now())
            ->chunkById(100, function ($subs) use (&$expired) {
                foreach ($subs as $sub) {
                    $sub->status = 'expired';
                    $sub->save();

                    $user = User::find($sub->user_id);
                    if ($user && ! $user->isPlatformAdmin()) {
                        $user->status = 'pending';
                        $user->save();
                        $user->tokens()->delete();
                    }
                    $expired++;
                }
            });

        $this->info("Expired {$expired} trial(s).");

        return self::SUCCESS;
    }
}
