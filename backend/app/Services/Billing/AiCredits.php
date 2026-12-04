<?php

namespace App\Services\Billing;

use App\Exceptions\PlanLimitException;
use App\Models\AiCreditEntry;
use App\Models\AgencySubscription;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Monthly AI credit ledger. Allowance comes from the plan (or an owner override); the ledger holds only
 * debits, refunds and owner adjustments for the calendar month. balance = allowance + sum(delta in period).
 * spend() runs in one transaction that locks the user's subscription row, so concurrent calls cannot overspend.
 */
class AiCredits
{
    public function __construct(private PlanLimits $limits) {}

    public function period(?\DateTimeInterface $at = null): string
    {
        return ($at ? \Carbon\Carbon::instance($at) : now())->utc()->format('Y-m');
    }

    public function resetsAt(): string
    {
        return now()->utc()->startOfMonth()->addMonth()->toIso8601String();
    }

    public function cost(string $action): int
    {
        return (int) (config("platform.ai_credit_costs.$action") ?? config('platform.ai_credit_costs.default', 1));
    }

    /** @return int|null null = unlimited (platform owner only) */
    public function allowance(User $u): ?int
    {
        $u = $u->tenant();
        if ($this->limits->exempt($u)) {
            return null;
        }

        return (int) ($u->subscription?->ai_credits_override ?? $this->limits->config($u)['ai_credits']);
    }

    public function used(User $u, ?string $period = null): int
    {
        $u = $u->tenant();
        return -1 * (int) AiCreditEntry::where('user_id', $u->id)->where('period', $period ?? $this->period())->whereIn('kind', ['debit', 'refund'])->sum('delta');
    }

    public function adjustments(User $u, ?string $period = null): int
    {
        $u = $u->tenant();
        return (int) AiCreditEntry::where('user_id', $u->id)->where('period', $period ?? $this->period())->where('kind', 'adjustment')->sum('delta');
    }

    public function balance(User $u): ?int
    {
        $u = $u->tenant();
        $a = $this->allowance($u);

        return $a === null ? null : $a + $this->adjustments($u) - $this->used($u);
    }

    /** Debit before the provider call. Throws PlanLimitException(AI_CREDITS_EXHAUSTED) when the month is used up. */
    public function spend(User $u, string $action, array $meta = []): ?AiCreditEntry
    {
        $u = $u->tenant();
        if ($this->limits->exempt($u)) {
            return null;
        }
        $cost = $this->cost($action);

        return DB::transaction(function () use ($u, $action, $cost, $meta) {
            // Serialize concurrent spenders of the same user. The subscription row exists for every agency; fall back to the user row.
            if (AgencySubscription::where('user_id', $u->id)->lockForUpdate()->first() === null) {
                User::whereKey($u->id)->lockForUpdate()->first();
            }
            $u->unsetRelation('subscription');
            $balance = $this->balance($u);
            if ($balance < $cost) {
                throw new PlanLimitException('AI_CREDITS_EXHAUSTED',
                    'The monthly AI credits for your plan are used up. They reset at the start of next month, or ask the platform owner for more.',
                    ['balance' => $balance, 'cost' => $cost, 'resets_at' => $this->resetsAt()]);
            }

            return AiCreditEntry::create(['user_id' => $u->id, 'period' => $this->period(), 'kind' => 'debit', 'delta' => -$cost, 'action' => $action, 'metadata' => $meta ?: null]);
        });
    }

    /** Return the credits of a debit whose provider call failed. */
    public function refund(?AiCreditEntry $debit, string $why): void
    {
        if ($debit === null) {
            return;
        }
        AiCreditEntry::create(['user_id' => $debit->user_id, 'period' => $debit->period, 'kind' => 'refund', 'delta' => -$debit->delta, 'action' => $debit->action, 'note' => $why, 'metadata' => ['refund_of' => $debit->id]]);
    }

    public function adjust(User $target, int $delta, string $note, User $actor): AiCreditEntry
    {
        return AiCreditEntry::create(['user_id' => $target->id, 'period' => $this->period(), 'kind' => 'adjustment', 'delta' => $delta, 'action' => 'owner_adjustment', 'note' => $note, 'actor_id' => $actor->id]);
    }

    public function summary(User $u): array
    {
        $u = $u->tenant();
        $a = $this->allowance($u);
        $used = $this->used($u);

        return [
            'period' => $this->period(),
            'resets_at' => $this->resetsAt(),
            'unlimited' => $a === null,
            'allowance' => $a,
            'adjustments' => $this->adjustments($u),
            'used' => $used,
            'balance' => $a === null ? null : $a + $this->adjustments($u) - $used,
        ];
    }
}
