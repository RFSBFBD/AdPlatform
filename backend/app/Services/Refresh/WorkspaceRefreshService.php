<?php

namespace App\Services\Refresh;

use App\Models\ConnectedAdAccount;
use App\Models\SyncRun;
use App\Models\User;
use App\Services\Advertising\Sync\AdDataSyncEngine;
use App\Services\OperationsResearch\OptimizationOrchestrator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * The client's own "refresh the numbers" action.
 *
 * It pulls every ad account of the workspace through the same sync engine the
 * scheduled job uses, then hands the metrics that were just written to the OR engine,
 * so the budget decision is computed on what was pulled this second and not on
 * yesterday's stored rows.
 *
 * One provider refusing (expired token, rate limit, hard error) is reported per
 * account. It never stops the other accounts and never stops the OR step.
 */
class WorkspaceRefreshService
{
    public function __construct(
        private readonly AdDataSyncEngine $engine,
        private readonly OptimizationOrchestrator $orchestrator,
    ) {}

    /**
     * @param  array<string,mixed>  $options  The same OR options the analytics page sends.
     * @return array<string,mixed>
     *
     * @throws RefreshCoolingDownException when no account was due
     */
    public function refresh(User $user, ?int $clientId, array $options = []): array
    {
        $accounts = $this->accounts($clientId);
        $cooldown = max(0, (int) config('refresh.cooldown_seconds', 300));

        $startedAt = Carbon::now();
        $started = microtime(true);

        $rows = [];
        $soonest = null;

        foreach ($accounts as $account) {
            $wait = $this->waitFor($account, $cooldown);
            if ($wait > 0) {
                $rows[] = $this->row($account, 'cooling_down', $wait, 0, null);
                $soonest = $soonest === null ? $wait : min($soonest, $wait);

                continue;
            }

            $accountStarted = microtime(true);
            $run = null;
            $failure = null;

            try {
                $run = $this->engine->syncAccount($account, 'manual');
            } catch (Throwable $e) {
                // The engine already turns provider failures into a failed run; this is
                // the last line of defence so one account cannot take the request down.
                $failure = $e->getMessage();
            }

            $duration = (int) round((microtime(true) - $accountStarted) * 1000);
            $account->refresh();
            [$result, $message] = $this->classify($account, $run, $failure);
            $rows[] = $this->row($account, $result, null, $duration, $message);
        }

        $ran = array_filter($rows, fn (array $row) => $row['result'] !== 'cooling_down');
        if ($accounts->isNotEmpty() && $ran === []) {
            throw new RefreshCoolingDownException($soonest ?? $cooldown, $accounts->count());
        }

        // The OR engine reads the metrics table, which the syncs above have just written.
        // A decision engine that fails must not throw away a pull that did happen: the
        // accounts' results are returned, and the failure is named separately.
        $or = null;
        $orError = null;
        try {
            $or = $this->orchestrator->run($user->tenantId(), $options);
        } catch (Throwable $e) {
            // The client gets a code, not a stack trace: the detail belongs in the log.
            $orError = 'decision_unavailable';
            Log::error('Workspace refresh: the OR step failed after a successful pull', [
                'tenant' => $user->tenantId(),
                'error' => $e->getMessage(),
            ]);
        }

        return [
            'started_at' => $startedAt->toIso8601String(),
            'finished_at' => Carbon::now()->toIso8601String(),
            'elapsed_ms' => (int) round((microtime(true) - $started) * 1000),
            'accounts' => $rows,
            'summary' => [
                'accounts' => count($rows),
                'succeeded' => count(array_filter($rows, fn ($r) => $r['result'] === 'success')),
                'failed' => count(array_filter($rows, fn ($r) => in_array($r['result'], ['failed', 'rate_limited'], true))),
                'needs_reconnect' => count(array_filter($rows, fn ($r) => $r['result'] === 'needs_reconnect')),
                'cooling_down' => count(array_filter($rows, fn ($r) => $r['result'] === 'cooling_down')),
            ],
            'or' => $or,
            'or_error' => $orError,
            'or_computed_at' => $or === null ? null : Carbon::now()->toIso8601String(),
        ];
    }

    /**
     * The accounts of the selected workspace only. The client scope middleware already
     * limits the query; the explicit client filter keeps the intent readable and keeps
     * accounts with no client assigned out of a single client's refresh.
     *
     * @return Collection<int,ConnectedAdAccount>
     */
    private function accounts(?int $clientId): Collection
    {
        return ConnectedAdAccount::query()
            ->when($clientId !== null, fn ($q) => $q->where('client_id', $clientId))
            ->where('status', '!=', 'disconnected')
            ->orderBy('id')
            ->limit(max(1, (int) config('refresh.max_accounts', 25)))
            ->get();
    }

    /** Seconds left before this account may be pulled again (0 when it is due). */
    private function waitFor(ConnectedAdAccount $account, int $cooldown): int
    {
        if ($cooldown === 0) {
            return 0;
        }

        $lastRun = SyncRun::where('connected_ad_account_id', $account->id)->max('started_at');
        $last = collect([$account->last_synced_at, $lastRun !== null ? Carbon::parse($lastRun) : null])
            ->filter()
            ->max();

        if ($last === null) {
            return 0;
        }

        $allowedAt = $last->copy()->addSeconds($cooldown);

        return $allowedAt->isFuture() ? max(1, (int) ceil(now()->diffInSeconds($allowedAt, false))) : 0;
    }

    /**
     * @return array{0:string,1:?string} the result code and the message to show
     */
    private function classify(ConnectedAdAccount $account, ?SyncRun $run, ?string $failure): array
    {
        if ($failure !== null) {
            return ['failed', $failure];
        }

        $status = (string) ($account->status ?? '');

        // The sync engine marks the account, so the page can say "reconnect this one"
        // instead of showing a generic failure.
        if ($status === 'token_expired') {
            return ['needs_reconnect', (string) ($run?->error_message ?? '')];
        }

        if ($status === 'rate_limited') {
            return ['rate_limited', (string) ($run?->error_message ?? '')];
        }

        if (($run?->status) === 'completed') {
            return ['success', null];
        }

        return ['failed', (string) ($run?->error_message ?? '')];
    }

    /** @return array<string,mixed> */
    private function row(ConnectedAdAccount $account, string $result, ?int $retryAfter, int $durationMs, ?string $message): array
    {
        return [
            'id' => $account->id,
            'client_id' => $account->client_id,
            'provider' => $account->provider,
            'account_name' => $account->account_name,
            'status' => $account->status,
            'result' => $result,
            'message' => $message,
            'duration_ms' => $durationMs,
            'retry_after_seconds' => $retryAfter,
            'last_synced_at' => $account->last_synced_at?->toIso8601String(),
        ];
    }
}
