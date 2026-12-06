<?php

namespace App\Services\Assistant;

use App\Models\AdminInboxItem;
use App\Models\AgencySubscription;
use App\Models\ConnectedAdAccount;
use App\Models\DiscountCode;
use App\Models\OptimizationRun;
use App\Models\Plan;
use App\Models\SyncRun;
use App\Models\TrialClaim;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Read-only platform tools the owner's assistant can call.
 *
 * Every method here only reads. There is no tool that changes a plan, a
 * subscription, a discount code, an ad account or anything else: the assistant
 * answers with data, and the owner makes the change in the console himself.
 * Results are small on purpose, and a cut list says it was cut.
 */
class PlatformAssistantTools
{
    /** name => description given to the model. The model may only call a name from this list. */
    public const DEFINITIONS = [
        'platform_overview' => 'Platform totals: agencies by subscription status and plan, ad accounts, pending approvals, new inbox items, rejected trial claims.',
        'list_agencies' => 'List agencies. Optional args: q (name or email search), status (subscription status: active|trial|pending|expired|none), plan (plan key), limit (1-50, default 20).',
        'agency_detail' => 'One agency in full. Args: id (numeric agency id) or email. Plan, subscription, dates, ad accounts, team seats, AI credits.',
        'plans' => 'The plan catalog the owner edits: key, labels, price in EGP, limits, whether it is active or featured.',
        'discount_codes' => 'Discount codes: code, percent, active, expiry, max uses and uses so far.',
        'admin_inbox' => 'Messages from the "suggest a feature" form and reset requests. Optional args: status (new|read|archived), limit (1-50, default 20).',
        'trial_claims' => 'Trial requests and their outcome. Optional args: outcome (granted|rejected), limit (1-50, default 20).',
        'site_analytics' => 'Landing page funnel. Optional arg: days (1-365, default 30).',
        'subscriptions_expiring' => 'Subscriptions whose paid period or trial ends within N days. Optional arg: days (1-90, default 14).',
        'optimization_runs' => 'The latest Operations Research runs across agencies with their status and a compact result summary. Optional args: agency_id, limit (1-20, default 10).',
        'sync_health' => 'The latest ad-account sync per account: agency, provider, status, when it ran and the failure message if it failed. Optional arg: only_failed (true/false).',
    ];

    /** @return string[] */
    public static function names(): array
    {
        return array_keys(self::DEFINITIONS);
    }

    public function call(string $tool, array $args): array
    {
        if (! array_key_exists($tool, self::DEFINITIONS)) {
            throw new AssistantBadReplyException("The assistant asked for an unknown tool [{$tool}].");
        }

        return match ($tool) {
            'platform_overview' => $this->overview(),
            'list_agencies' => $this->agencies($args),
            'agency_detail' => $this->agencyDetail($args),
            'plans' => $this->plans(),
            'discount_codes' => $this->discountCodes(),
            'admin_inbox' => $this->inbox($args),
            'trial_claims' => $this->trialClaims($args),
            'site_analytics' => $this->siteAnalytics($args),
            'subscriptions_expiring' => $this->subscriptionsExpiring($args),
            'optimization_runs' => $this->optimizationRuns($args),
            'sync_health' => $this->syncHealth($args),
        };
    }

    private function overview(): array
    {
        $byStatus = [];
        foreach (AgencySubscription::selectRaw('status, count(*) as c')->groupBy('status')->pluck('c', 'status') as $k => $v) {
            $byStatus[(string) ($k ?: 'none')] = (int) $v;
        }
        $byPlan = [];
        foreach (AgencySubscription::selectRaw('plan, count(*) as c')->groupBy('plan')->pluck('c', 'plan') as $k => $v) {
            $byPlan[(string) ($k ?: 'none')] = (int) $v;
        }

        return [
            'agencies' => User::role('Agency')->count(),
            'by_subscription_status' => $byStatus,
            'by_plan' => $byPlan,
            'suspended' => User::role('Agency')->where('status', 'suspended')->count(),
            'connected_ad_accounts' => ConnectedAdAccount::withoutGlobalScopes()->count(),
            'new_inbox_items' => AdminInboxItem::where('status', AdminInboxItem::STATUS_NEW)->count(),
            'trial_claims_rejected' => TrialClaim::where('outcome', TrialClaim::OUTCOME_REJECTED)->count(),
            'note' => 'Subscription statuses are labels the owner sets; no payment provider is connected, so this is not revenue.',
        ];
    }

    private function agencies(array $args): array
    {
        $limit = min(50, max(1, (int) ($args['limit'] ?? 20)));
        $query = User::with('subscription')->role('Agency')->orderByDesc('id');

        if ($term = trim((string) ($args['q'] ?? ''))) {
            $like = '%' . str_replace(['%', '_'], ['\%', '\_'], mb_strtolower($term)) . '%';
            $query->where(fn ($w) => $w->whereRaw('lower(name) like ?', [$like])->orWhereRaw('lower(email) like ?', [$like]));
        }
        if ($status = trim((string) ($args['status'] ?? ''))) {
            $query->whereHas('subscription', fn ($w) => $w->where('status', $status));
        }
        if ($plan = trim((string) ($args['plan'] ?? ''))) {
            $query->whereHas('subscription', fn ($w) => $w->where('plan', $plan));
        }

        $rows = $query->limit($limit + 1)->get();
        $cut = $rows->count() > $limit;

        return [
            'agencies' => $rows->take($limit)->map(fn (User $u) => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'account_status' => $u->status,
                'plan' => $u->subscription?->plan,
                'subscription_status' => $u->subscription?->status,
                'trial_ends_at' => $u->subscription?->trial_ends_at?->toDateString(),
                'period_ends' => $u->subscription?->current_period_end?->toDateString(),
                'joined' => $u->created_at?->toDateString(),
            ])->all(),
            'returned' => min($limit, $rows->count()),
            'more_available' => $cut,
        ];
    }

    private function agencyDetail(array $args): array
    {
        $query = User::with('subscription')->role('Agency');
        if (! empty($args['id'])) {
            $query->whereKey((int) $args['id']);
        } elseif (! empty($args['email'])) {
            $query->whereRaw('lower(email) = ?', [mb_strtolower(trim((string) $args['email']))]);
        } else {
            return ['error' => 'Pass an agency id or an email.'];
        }

        $u = $query->first();
        if (! $u) {
            return ['error' => 'No agency with that id or email.'];
        }

        $accounts = ConnectedAdAccount::withoutGlobalScopes()->where('user_id', $u->id)->get(['id', 'provider', 'account_name', 'currency', 'status', 'last_synced_at']);
        $sub = $u->subscription;

        return [
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'account_status' => $u->status,
            'joined' => $u->created_at?->toDateString(),
            'role' => $u->getRoleNames()->first(),
            'subscription' => $sub ? [
                'plan' => $sub->plan,
                'status' => $sub->status,
                'billing_interval' => $sub->billing_interval,
                'trial_ends_at' => $sub->trial_ends_at?->toDateString(),
                'current_period_end' => $sub->current_period_end?->toDateString(),
                'discount_code' => $sub->discount_code,
                'extra_workspaces' => (int) $sub->extra_workspaces,
                'whatsapp' => $sub->whatsapp,
                'notes' => $sub->notes,
                'ai_credits' => app(\App\Services\Billing\AiCredits::class)->summary($u),
            ] : null,
            'ad_accounts' => $accounts->map(fn ($a) => [
                'id' => $a->id,
                'provider' => $a->provider,
                'name' => $a->account_name,
                'currency' => $a->currency,
                'status' => $a->status,
                'last_synced_at' => $a->last_synced_at?->toIso8601String(),
            ])->all(),
            'team_members' => User::where('agency_owner_id', $u->id)->count(),
            'clients' => DB::table('clients')->where('user_id', $u->id)->count(),
        ];
    }

    private function plans(): array
    {
        $out = [];
        foreach (Plan::catalog() as $key => $row) {
            $out[] = [
                'key' => $key,
                'label_ar' => $row['label_ar'] ?? null,
                'label_en' => $row['label_en'] ?? null,
                'price_egp' => $row['price_egp'] ?? null,
                'workspaces' => $row['workspaces'] ?? null,
                'seats' => $row['seats'] ?? null,
                'platforms' => $row['platforms'] ?? null,
                'ai_credits' => $row['ai_credits'] ?? null,
                'max_ad_accounts' => $row['max_ad_accounts'] ?? null,
                'is_active' => (bool) ($row['is_active'] ?? false),
                'is_featured' => (bool) ($row['is_featured'] ?? false),
            ];
        }

        return ['plans' => $out, 'note' => 'Prices are the owner-set labels shown on the plans page; the platform takes no payment.'];
    }

    private function discountCodes(): array
    {
        return ['codes' => DiscountCode::orderByDesc('id')->limit(50)->get()->map(fn (DiscountCode $d) => [
            'code' => $d->code,
            'percent' => $d->percent,
            'is_active' => (bool) $d->is_active,
            'expires_at' => $d->expires_at?->toDateString(),
            'max_uses' => $d->max_uses,
            'uses' => (int) $d->uses,
            'note' => $d->note,
        ])->all()];
    }

    private function inbox(array $args): array
    {
        $limit = min(50, max(1, (int) ($args['limit'] ?? 20)));
        $query = AdminInboxItem::orderByDesc('id');
        if ($status = trim((string) ($args['status'] ?? ''))) {
            $query->where('status', $status);
        }

        return [
            'items' => $query->limit($limit)->get()->map(fn (AdminInboxItem $i) => [
                'id' => $i->id,
                'type' => $i->type,
                'status' => $i->status,
                'name' => $i->name,
                'email' => $i->email,
                'message' => mb_substr((string) $i->message, 0, 300),
                'received_at' => $i->created_at?->toIso8601String(),
            ])->all(),
            'new_count' => AdminInboxItem::where('status', AdminInboxItem::STATUS_NEW)->count(),
        ];
    }

    private function trialClaims(array $args): array
    {
        $limit = min(50, max(1, (int) ($args['limit'] ?? 20)));
        $query = TrialClaim::orderByDesc('id');
        if ($outcome = trim((string) ($args['outcome'] ?? ''))) {
            $query->where('outcome', $outcome);
        }

        return [
            'claims' => $query->limit($limit)->get()->map(fn (TrialClaim $c) => [
                'id' => $c->id,
                'user_id' => $c->user_id,
                'email' => $c->email,
                'phone' => $c->phone_e164,
                'outcome' => $c->outcome,
                'reason' => $c->reason,
                'granted_manually' => (bool) $c->granted_manually,
                'created_at' => $c->created_at?->toIso8601String(),
            ])->all(),
            'rejected_total' => TrialClaim::where('outcome', TrialClaim::OUTCOME_REJECTED)->count(),
        ];
    }

    private function siteAnalytics(array $args): array
    {
        $days = min(365, max(1, (int) ($args['days'] ?? 30)));
        $since = now()->subDays($days);
        $base = fn () => DB::table('site_events')->where('created_at', '>=', $since);

        return [
            'days' => $days,
            'visitors' => (int) $base()->where('event', 'page_view')->distinct()->count('visitor_id'),
            'page_views' => (int) $base()->where('event', 'page_view')->count(),
            'clicks' => $base()->where('event', 'click')->selectRaw('target, count(*) as c')->groupBy('target')->pluck('c', 'target')->map(fn ($v) => (int) $v)->all(),
            'signups' => (int) User::role('Agency')->where('created_at', '>=', $since)->count(),
            'note' => 'First-party landing events only, and only while platform tracking is switched on.',
        ];
    }

    private function subscriptionsExpiring(array $args): array
    {
        $days = min(90, max(1, (int) ($args['days'] ?? 14)));
        $until = now()->addDays($days);

        $rows = AgencySubscription::with('user')
            ->where(fn ($q) => $q
                ->whereBetween('current_period_end', [now(), $until])
                ->orWhereBetween('trial_ends_at', [now(), $until]))
            ->orderBy('current_period_end')
            ->limit(50)
            ->get();

        return [
            'days' => $days,
            'agencies' => $rows->map(fn (AgencySubscription $s) => [
                'user_id' => $s->user_id,
                'name' => $s->user?->name,
                'email' => $s->user?->email,
                'plan' => $s->plan,
                'status' => $s->status,
                'trial_ends_at' => $s->trial_ends_at?->toDateString(),
                'current_period_end' => $s->current_period_end?->toDateString(),
            ])->all(),
        ];
    }

    private function optimizationRuns(array $args): array
    {
        $limit = min(20, max(1, (int) ($args['limit'] ?? 10)));
        $query = OptimizationRun::query()->orderByDesc('id');
        if (! empty($args['agency_id'])) {
            $query->where('user_id', (int) $args['agency_id']);
        }

        $runs = $query->limit($limit)->get();
        $names = User::whereIn('id', $runs->pluck('user_id')->unique()->all())->pluck('name', 'id');

        return [
            'runs' => $runs->map(fn (OptimizationRun $r) => [
                'id' => $r->id,
                'agency' => $names[$r->user_id] ?? null,
                'status' => $r->status,
                'engine' => $r->engine,
                'model' => $r->model_name,
                'created_at' => $r->created_at?->toIso8601String(),
                'result_summary' => $this->compactResult($r->result),
            ])->all(),
            'note' => 'Numbers come from the deterministic OR engine; the assistant only reports what is stored.',
        ];
    }

    private function syncHealth(array $args): array
    {
        $onlyFailed = filter_var($args['only_failed'] ?? false, FILTER_VALIDATE_BOOLEAN);
        $runs = SyncRun::orderByDesc('id')->limit(300)->get()->unique('connected_ad_account_id')->values();
        $accounts = ConnectedAdAccount::withoutGlobalScopes()
            ->whereIn('id', $runs->pluck('connected_ad_account_id')->all())
            ->get(['id', 'user_id', 'provider', 'account_name', 'status', 'last_synced_at'])
            ->keyBy('id');
        $agencies = User::whereIn('id', $accounts->pluck('user_id')->unique()->all())->pluck('name', 'id');

        $rows = $runs->map(function (SyncRun $run) use ($accounts, $agencies) {
            $account = $accounts->get($run->connected_ad_account_id);

            return [
                'account_id' => $run->connected_ad_account_id,
                'agency' => $account ? ($agencies[$account->user_id] ?? null) : null,
                'provider' => $account?->provider,
                'account' => $account?->account_name,
                'account_status' => $account?->status,
                'last_run_status' => $run->status,
                'finished_at' => $run->completed_at?->toIso8601String() ?? $run->started_at?->toIso8601String(),
                'error' => $run->error_message ? mb_substr((string) $run->error_message, 0, 200) : null,
            ];
        });

        if ($onlyFailed) {
            $rows = $rows->filter(fn (array $r) => in_array($r['last_run_status'], ['failed', 'error', 'rate_limited'], true));
        }

        return [
            'accounts' => $rows->take(50)->values()->all(),
            'failed' => $rows->filter(fn (array $r) => in_array($r['last_run_status'], ['failed', 'error', 'rate_limited'], true))->count(),
            'note' => 'Latest sync per account only; accounts that never ran are absent.',
        ];
    }

    /** Scalars only, strings cut short, arrays counted: the model gets the shape, not the whole payload. */
    private function compactResult(mixed $result): array
    {
        if (! is_array($result)) {
            return [];
        }

        $out = [];
        foreach (array_slice($result, 0, 25, true) as $key => $value) {
            if (is_scalar($value) || $value === null) {
                $out[$key] = is_string($value) ? mb_substr($value, 0, 120) : $value;
            } elseif (is_array($value)) {
                $out[$key] = '[' . count($value) . ' items]';
            }
        }

        return $out;
    }
}
