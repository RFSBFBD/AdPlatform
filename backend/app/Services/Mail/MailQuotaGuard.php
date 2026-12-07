<?php

namespace App\Services\Mail;

use App\Models\AdminInboxItem;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

/**
 * Daily send budget for the mail transport.
 *
 * The free tiers of every transactional provider are small (Resend: 100/day,
 * Gmail API: ~500/day). An attacker who can trigger sends, or a broken loop,
 * spends that budget in minutes and then every real verification code and
 * password reset silently stops going out. Counting every send here and
 * refusing past the budget turns that silent outage into a visible, reversible
 * stop that an admin is told about.
 */
class MailQuotaGuard
{
    public function dailyLimit(): int
    {
        return max(1, (int) config('mail_guard.daily_limit', 400));
    }

    public function used(): int
    {
        return (int) Cache::get($this->counterKey(), 0);
    }

    public function remaining(): int
    {
        return max(0, $this->dailyLimit() - $this->used());
    }

    /**
     * @param  string[]  $recipients
     */
    public function allows(array $recipients = []): bool
    {
        if ($this->used() < $this->dailyLimit()) {
            return true;
        }

        return $this->allBypassed($recipients);
    }

    /**
     * @param  string[]  $recipients
     */
    public function recordSend(array $recipients = []): int
    {
        $key = $this->counterKey();

        if (Cache::add($key, 1, now()->endOfDay())) {
            $used = 1;
        } else {
            $used = (int) Cache::increment($key);
        }

        $this->alertOnce('mail.quota.warning', $used >= $this->warnThreshold(), fn () => $this->raiseAlert(
            'Qarrarat mail quota at '.$used.'/'.$this->dailyLimit().' for today. New sends stop when the budget is spent.'
        ));

        return $used;
    }

    /**
     * @param  string[]  $recipients
     */
    public function recordBlocked(array $recipients = []): void
    {
        Log::warning('mail.quota.exhausted', [
            'used' => $this->used(),
            'limit' => $this->dailyLimit(),
            'recipients' => count($recipients),
        ]);

        $this->alertOnce('mail.quota.blocked', true, fn () => $this->raiseAlert(
            'Mail budget spent for today ('.$this->used().'/'.$this->dailyLimit().'). Sends are refused until midnight; verification codes and password resets will not go out.'
        ));
    }

    public function warnThreshold(): int
    {
        $fraction = (float) config('mail_guard.warn_at', 0.8);

        return (int) ceil($this->dailyLimit() * min(1.0, max(0.1, $fraction)));
    }

    private function counterKey(): string
    {
        return 'mail.quota.count.'.now()->toDateString();
    }

    /**
     * @param  string[]  $recipients
     */
    private function allBypassed(array $recipients): bool
    {
        $allowed = array_map('strtolower', (array) config('mail_guard.bypass_emails', []));

        if ($allowed === [] || $recipients === []) {
            return false;
        }

        foreach ($recipients as $address) {
            if (! in_array(strtolower((string) $address), $allowed, true)) {
                return false;
            }
        }

        return true;
    }

    private function alertOnce(string $key, bool $condition, callable $raise): void
    {
        if (! $condition) {
            return;
        }

        if (! Cache::add($key.'.'.now()->toDateString(), now()->toIso8601String(), now()->endOfDay())) {
            return;
        }

        $raise();
    }

    private function raiseAlert(string $message): void
    {
        try {
            AdminInboxItem::create([
                'type' => AdminInboxItem::TYPE_MAIL_TRANSPORT,
                'name' => 'Qarrarat mail quota',
                'email' => (string) config('mail.from.address'),
                'message' => $message,
                'status' => AdminInboxItem::STATUS_NEW,
            ]);
        } catch (\Throwable $e) {
            Log::warning('mail.quota.alert_not_recorded', ['error' => $e->getMessage()]);
        }
    }
}
