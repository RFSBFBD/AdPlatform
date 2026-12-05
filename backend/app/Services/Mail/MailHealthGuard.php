<?php

namespace App\Services\Mail;

use App\Models\AdminInboxItem;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

/**
 * Keeps a broken mail transport from going quiet. A revoked or expired Gmail
 * refresh token stops every verification code and password reset, and until now
 * the only trace was an exception inside a single request. Every failure is
 * logged, and the owner gets one inbox item per window instead of one per try.
 */
class MailHealthGuard
{
    private const ALERT_CACHE_KEY = 'mail.health.alerted';
    private const ALERT_COOLDOWN_HOURS = 6;

    /** @param array<string, mixed> $context */
    public function recordFailure(string $reason, array $context = []): void
    {
        Log::error('mail.transport.unhealthy', ['reason' => $reason] + $context);

        if (! Cache::add(self::ALERT_CACHE_KEY, now()->toIso8601String(), now()->addHours(self::ALERT_COOLDOWN_HOURS))) {
            return; // already raised in this window
        }

        try {
            AdminInboxItem::create([
                'type' => AdminInboxItem::TYPE_MAIL_TRANSPORT,
                'name' => 'Qarrarat mail',
                'email' => (string) config('mail.from.address'),
                'message' => 'The Gmail API transport cannot send: '.$reason.'. Verification codes and password resets are not going out until the refresh token is replaced.',
                'status' => AdminInboxItem::STATUS_NEW,
            ]);
        } catch (\Throwable $e) {
            Log::warning('mail.health.alert_not_recorded', ['error' => $e->getMessage()]);
        }
    }

    public function recordRecovery(): void
    {
        if (Cache::pull(self::ALERT_CACHE_KEY) !== null) {
            Log::info('mail.transport.recovered');
        }
    }
}
