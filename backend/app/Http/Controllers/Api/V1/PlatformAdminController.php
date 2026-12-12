<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AgencySubscription;
use App\Models\DiscountCode;
use App\Models\AuditLog;
use App\Models\ConnectedAdAccount;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Owner admin panel API. Every agency is one User row (its data is already scoped by user_id).
 * Subscriptions are labels only: no billing provider is connected and no card data is stored.
 */
class PlatformAdminController extends Controller
{
    private function accountCounts(): array
    {
        return ConnectedAdAccount::withoutGlobalScopes()
            ->selectRaw('user_id, count(*) as c')
            ->groupBy('user_id')
            ->pluck('c', 'user_id')
            ->all();
    }

    private function row(User $u, array $counts): array
    {
        $sub = $u->subscription;
        $plan = $sub?->plan;
        $cfg = $plan ? (\App\Models\Plan::catalog()[$plan] ?? config("platform.plans.$plan")) : null;
        $accounts = (int) ($counts[$u->id] ?? 0);
        $max = $cfg['max_ad_accounts'] ?? null;

        return [
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'role' => $u->getRoleNames()->first(),
            'account_status' => $u->status,
            'created_at' => $u->created_at?->toIso8601String(),
            'ad_accounts' => $accounts,
            'subscription' => $sub ? [
                'plan' => $sub->plan,
                'status' => $sub->status,
                'trial_ends_at' => $sub->trial_ends_at?->toIso8601String(),
                'current_period_end' => $sub->current_period_end?->toIso8601String(),
                'notes' => $sub->notes,
                'whatsapp' => $sub->whatsapp,
                'max_ad_accounts' => $max,
                'billing_interval' => $sub->billing_interval,
                'discount_code' => $sub->discount_code,
                'discount_percent' => $sub->discount_percent,
                'extra_workspaces' => (int) $sub->extra_workspaces,
                'credits' => app(\App\Services\Billing\AiCredits::class)->summary($u),
                'over_limit' => $max !== null && $accounts > $max,
            ] : null,
        ];
    }

    /**
     * Counters only: the numbers are aggregated in the database so this stays fast
     * however many agencies exist. The plan breakdown is paginated because the owner
     * can add plans freely.
     */
    public function overview(Request $request): JsonResponse
    {
        $perPage = min(100, max(1, $request->integer('per_page', 25)));
        $page = max(1, $request->integer('page', 1));

        $byStatus = ['none' => 0];
        foreach ((array) config('platform.statuses') as $s) {
            $byStatus[$s] = 0;
        }
        $byPlan = [];

        $counts = DB::query()
            ->fromSub(User::query()->select('users.id')->toBase(), 'u')
            ->leftJoinSub(
                AgencySubscription::query()
                    ->selectRaw('distinct on (user_id) user_id, status, plan')
                    ->orderBy('user_id')
                    ->orderByDesc('id')
                    ->toBase(),
                's',
                's.user_id',
                '=',
                'u.id'
            )
            ->selectRaw("coalesce(s.status, 'none') as st, coalesce(s.plan, '') as pl, count(*) as c")
            ->groupBy('st', 'pl')
            ->get();

        $agencies = 0;
        foreach ($counts as $row) {
            $n = (int) $row->c;
            $agencies += $n;
            $byStatus[$row->st] = ($byStatus[$row->st] ?? 0) + $n;
            if ($row->pl !== '') {
                $byPlan[$row->pl] = ($byPlan[$row->pl] ?? 0) + $n;
            }
        }
        arsort($byPlan);

        return response()->json(['success' => true, 'data' => [
            'agencies' => $agencies,
            'suspended' => User::whereNotNull('status')->where('status', '!=', 'active')->count(),
            'locked' => User::where(fn ($w) => $w
                ->whereHas('subscription', fn ($s) => $s
                    ->whereIn('status', ['expired', 'past_due', 'canceled'])
                    ->orWhere(fn ($t) => $t->where('status', 'trial')->where('trial_ends_at', '<=', now())))
                ->orWhere(fn ($w2) => $w2->whereNotNull('status')->where('status', '!=', 'active')))->count(),
            'by_subscription_status' => $byStatus,
            'by_plan' => array_slice($byPlan, ($page - 1) * $perPage, $perPage, true),
            'connected_ad_accounts' => ConnectedAdAccount::withoutGlobalScopes()->count(),
            // The admin reads plan copy from the same rows the customer pages use.
            'plans' => \App\Models\Plan::catalog(),
            'statuses' => config('platform.statuses'),
            'billing_connected' => false,
        ], 'meta' => [
            'by_plan' => ['current_page' => $page, 'per_page' => $perPage, 'total' => count($byPlan), 'last_page' => max(1, (int) ceil(count($byPlan) / $perPage))],
        ]]);
    }

    public function agencies(Request $request): JsonResponse
    {
        $q = User::with(['subscription', 'roles'])->orderByDesc('id');
        if ($term = trim((string) $request->query('q', ''))) {
            $like = '%' . str_replace(['%', '_'], ['\%', '\_'], $term) . '%';
            $q->where(fn ($w) => $w->where('name', 'ilike', $like)->orWhere('email', 'ilike', $like));
        }
        // One switch for "accounts that cannot sign in": trial run out, or a plan that
        // is not active any more. Same rule the API middleware enforces, so the list
        // cannot drift from what the customer actually experiences.
        if ($request->boolean('locked')) {
            $q->where(fn ($w) => $w
                ->whereHas('subscription', fn ($s) => $s
                    ->whereIn('status', ['expired', 'past_due', 'canceled'])
                    ->orWhere(fn ($t) => $t->where('status', 'trial')->where('trial_ends_at', '<=', now())))
                ->orWhere(fn ($w2) => $w2->whereNotNull('status')->where('status', '!=', 'active')));
        }
        if ($status = $request->query('subscription_status')) {
            $status === 'none'
                ? $q->whereDoesntHave('subscription')
                : $q->whereHas('subscription', fn ($w) => $w->where('status', $status));
        }
        $page = $q->paginate(min(100, max(1, $request->integer('per_page', 25))));
        $counts = $this->accountCounts();

        return response()->json([
            'success' => true,
            'data' => collect($page->items())->map(fn ($u) => $this->row($u, $counts))->all(),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()],
        ]);
    }

    public function show(int $id): JsonResponse
    {
        $u = User::with(['subscription', 'roles'])->findOrFail($id);

        return response()->json(['success' => true, 'data' => $this->row($u, $this->accountCounts())]);
    }

    public function updateSubscription(Request $request, int $id): JsonResponse
    {
        $u = User::findOrFail($id);
        $data = $request->validate([
            'plan' => ['required', 'string', Rule::in(\App\Models\Plan::keys())],
            'status' => ['required', 'string', Rule::in(config('platform.statuses'))],
            'trial_ends_at' => 'nullable|date',
            'current_period_end' => 'nullable|date',
            'notes' => 'nullable|string|max:2000',
            'billing_interval' => ['sometimes', Rule::in(['monthly', 'yearly'])],
            'extra_workspaces' => 'sometimes|integer|min:0|max:500',
            'ai_credits_override' => 'sometimes|nullable|integer|min:0|max:1000000',
        ]);
        if ($data['status'] === 'trial' && empty($data['trial_ends_at'])) {
            $existing = $u->subscription?->trial_ends_at;
            $data['trial_ends_at'] = $existing ?? now()->addDays(config('platform.trial_days'));
        }
        $old = $u->subscription?->only(['plan', 'status']);
        AgencySubscription::updateOrCreate(['user_id' => $u->id], $data);
        $this->countDiscountUse($u->fresh('subscription'), $old['status'] ?? null);
        // Activating a subscription re-opens a pending or suspended-for-expiry account.
        if ($data['status'] === 'active' && $u->status !== 'active') {
            $u->status = 'active';
            $u->save();
        }
        AuditLog::log('platform.subscription_updated', $request->user()->id, 'User', (string) $u->id, [
            'old' => $old, 'new' => ['plan' => $data['plan'], 'status' => $data['status']],
        ]);

        return response()->json(['success' => true, 'data' => $this->row($u->fresh(['subscription', 'roles']), $this->accountCounts())]);
    }

    public function credits(Request $request, int $id): JsonResponse
    {
        $u = User::with('subscription')->findOrFail($id);
        $svc = app(\App\Services\Billing\AiCredits::class);

        return response()->json(['success' => true, 'data' => [
            'summary' => $svc->summary($u),
            'history' => \App\Models\AiCreditEntry::where('user_id', $u->id)->latest('id')->limit(100)->get(),
        ]]);
    }

    /** Owner grants (positive) or removes (negative) credits for the current month. Always recorded with a note and the actor. */
    public function adjustCredits(Request $request, int $id): JsonResponse
    {
        $u = User::with('subscription')->findOrFail($id);
        $v = $request->validate(['delta' => 'required|integer|not_in:0|between:-100000,100000', 'note' => 'required|string|max:300']);
        $svc = app(\App\Services\Billing\AiCredits::class);
        $svc->adjust($u, (int) $v['delta'], $v['note'], $request->user());
        AuditLog::log('platform.ai_credits_adjusted', $request->user()->id, 'User', (string) $u->id, ['delta' => (int) $v['delta']]);

        return response()->json(['success' => true, 'data' => ['summary' => $svc->summary($u->fresh('subscription'))]]);
    }

    public function suspend(Request $request, int $id): JsonResponse
    {
        return $this->setStatus($request, $id, 'suspended');
    }

    public function activate(Request $request, int $id): JsonResponse
    {
        return $this->setStatus($request, $id, 'active');
    }

    /**
     * Removes an account from the platform without losing it: the row is soft
     * deleted, its tokens are revoked so no session survives, and the reason is
     * written to the audit log with the operator who did it.
     *
     * The confirmation the operator typed has to match the account name, so a
     * mis-click on the wrong row cannot remove a paying customer.
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'confirm' => ['required', 'string', 'max:191'],
        ]);

        $user = User::findOrFail($id);

        if ($user->id === $request->user()->id) {
            return response()->json(['success' => false, 'error' => [
                'code' => 'ACTION_NOT_ALLOWED', 'message' => 'You cannot delete the account you are signed in with.',
            ]], 403);
        }

        if ($user->isPlatformAdmin()) {
            return response()->json(['success' => false, 'error' => [
                'code' => 'ACTION_NOT_ALLOWED', 'message' => 'A platform owner account cannot be deleted.',
            ]], 403);
        }

        if (mb_strtolower(trim($data['confirm'])) !== mb_strtolower(trim((string) $user->name))) {
            return response()->json(['success' => false, 'error' => [
                'code' => 'CONFIRMATION_MISMATCH',
                'message' => 'Type the account name exactly to confirm the deletion.',
            ]], 422);
        }

        // A deleted account must not keep a live session or a working token.
        $user->tokens()->delete();

        AuditLog::log('platform.agency_deleted', $request->user()->id, 'User', (string) $user->id, [
            'email' => $user->email,
            'name' => $user->name,
            'status' => $user->status,
            'soft_delete' => true,
        ]);

        $user->delete();

        return response()->json([
            'success' => true,
            'message' => 'The account was removed. Its data is kept and the removal is in the audit log.',
            'data' => ['id' => $user->id, 'deleted_at' => $user->deleted_at?->toIso8601String()],
        ]);
    }

    /**
     * A discount code is spent when the account it belongs to is activated, once.
     * The counter is an atomic SQL increment, not a read-modify-write.
     */
    private function countDiscountUse(User $u, ?string $previousStatus): void
    {
        $sub = $u->subscription;
        if ($sub === null || $sub->status !== 'active' || $previousStatus === 'active') {
            return;
        }
        if (! empty($sub->discount_code)) {
            DiscountCode::where('code', $sub->discount_code)->increment('uses');
        }
    }

    private function setStatus(Request $request, int $id, string $status): JsonResponse
    {
        $u = User::findOrFail($id);
        if ($u->id === $request->user()->id || $u->isPlatformAdmin()) {
            return response()->json(['success' => false, 'error' => [
                'code' => 'ACTION_NOT_ALLOWED', 'message' => 'The platform owner account cannot be suspended.',
            ]], 403);
        }
        $previous = $u->subscription?->status;
        $u->forceFill(['status' => $status])->save();

        if ($status === 'active') {
            // Activation is the moment a plan becomes real: an account must never be
            // active with no subscription row, or it would run with no limits at all.
            $sub = AgencySubscription::where('user_id', $u->id)->latest('id')->first();
            if (! $sub) {
                $sub = new AgencySubscription(['user_id' => $u->id, 'plan' => 'starter', 'billing_interval' => 'monthly']);
            }
            $sub->status = 'active';
            $sub->current_period_end = $sub->current_period_end ?? now()->addMonth();
            $sub->save();
            $this->countDiscountUse($u->fresh('subscription'), $previous);
        } else {
            $u->tokens()->delete();
        }
        AuditLog::log("platform.agency_{$status}", $request->user()->id, 'User', (string) $u->id, []);

        return response()->json(['success' => true, 'data' => $this->row($u->fresh(['subscription', 'roles']), $this->accountCounts())]);
    }
}
