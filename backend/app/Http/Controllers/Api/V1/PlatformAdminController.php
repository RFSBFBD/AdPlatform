<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AgencySubscription;
use App\Models\AuditLog;
use App\Models\ConnectedAdAccount;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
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
        $cfg = $plan ? config("platform.plans.$plan") : null;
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
                'over_limit' => $max !== null && $accounts > $max,
            ] : null,
        ];
    }

    public function overview(): JsonResponse
    {
        $users = User::with('subscription')->get();
        $byStatus = ['none' => 0];
        foreach (config('platform.statuses') as $s) {
            $byStatus[$s] = 0;
        }
        $byPlan = [];
        foreach ($users as $u) {
            $s = $u->subscription?->status ?? 'none';
            $byStatus[$s] = ($byStatus[$s] ?? 0) + 1;
            if ($u->subscription) {
                $byPlan[$u->subscription->plan] = ($byPlan[$u->subscription->plan] ?? 0) + 1;
            }
        }

        return response()->json(['success' => true, 'data' => [
            'agencies' => $users->count(),
            'suspended' => $users->where('status', '!=', 'active')->whereNotNull('status')->count(),
            'by_subscription_status' => $byStatus,
            'by_plan' => $byPlan,
            'connected_ad_accounts' => ConnectedAdAccount::withoutGlobalScopes()->count(),
            'plans' => config('platform.plans'),
            'statuses' => config('platform.statuses'),
            'billing_connected' => false,
        ]]);
    }

    public function agencies(Request $request): JsonResponse
    {
        $q = User::with(['subscription', 'roles'])->orderByDesc('id');
        if ($term = trim((string) $request->query('q', ''))) {
            $like = '%' . str_replace(['%', '_'], ['\%', '\_'], $term) . '%';
            $q->where(fn ($w) => $w->where('name', 'ilike', $like)->orWhere('email', 'ilike', $like));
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
            'plan' => ['required', 'string', Rule::in(array_keys(config('platform.plans')))],
            'status' => ['required', 'string', Rule::in(config('platform.statuses'))],
            'trial_ends_at' => 'nullable|date',
            'current_period_end' => 'nullable|date',
            'notes' => 'nullable|string|max:2000',
        ]);
        if ($data['status'] === 'trial' && empty($data['trial_ends_at'])) {
            $existing = $u->subscription?->trial_ends_at;
            $data['trial_ends_at'] = $existing ?? now()->addDays(config('platform.trial_days'));
        }
        $old = $u->subscription?->only(['plan', 'status']);
        AgencySubscription::updateOrCreate(['user_id' => $u->id], $data);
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

    public function suspend(Request $request, int $id): JsonResponse
    {
        return $this->setStatus($request, $id, 'suspended');
    }

    public function activate(Request $request, int $id): JsonResponse
    {
        return $this->setStatus($request, $id, 'active');
    }

    private function setStatus(Request $request, int $id, string $status): JsonResponse
    {
        $u = User::findOrFail($id);
        if ($u->id === $request->user()->id || $u->isPlatformAdmin()) {
            return response()->json(['success' => false, 'error' => [
                'code' => 'ACTION_NOT_ALLOWED', 'message' => 'The platform owner account cannot be suspended.',
            ]], 403);
        }
        $u->forceFill(['status' => $status])->save();
        if ($status !== 'active') {
            $u->tokens()->delete();
        }
        AuditLog::log("platform.agency_{$status}", $request->user()->id, 'User', (string) $u->id, []);

        return response()->json(['success' => true, 'data' => $this->row($u->fresh(['subscription', 'roles']), $this->accountCounts())]);
    }
}
