<?php

namespace App\Services\Ai;

use App\Models\AgencySubscription;
use App\Models\ConnectedAdAccount;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Read-only tools the owner AI chat can call. Every method returns a small
 * JSON-safe array; nothing here mutates anything, and the data is exactly
 * what the owner admin page already shows.
 */
class PlatformAiTools
{
    public const DEFINITIONS = [
        'overview' => 'Counts of agencies by subscription status and plan, plus connected ad accounts.',
        'agencies' => 'List agencies. Optional args: q (name/email search), status (subscription status), limit (max 20).',
        'agency_detail' => 'One agency by numeric id: plan, status, period end, WhatsApp, ad accounts.',
        'site_analytics' => 'Landing page funnel. Optional arg: days (1-365, default 30).',
    ];

    public function call(string $tool, array $args): array
    {
        return match ($tool) {
            'overview' => $this->overview(),
            'agencies' => $this->agencies($args),
            'agency_detail' => $this->agencyDetail((int) ($args['id'] ?? 0)),
            'site_analytics' => $this->siteAnalytics((int) ($args['days'] ?? 30)),
            default => ['error' => "Unknown tool: {$tool}"],
        };
    }

    private function overview(): array
    {
        $byStatus = [];
        foreach (AgencySubscription::selectRaw('status, count(*) as c')->groupBy('status')->pluck('c', 'status') as $k => $v) {
            $byStatus[$k] = (int) $v;
        }

        return [
            'agencies' => User::role('Agency')->count(),
            'by_subscription_status' => $byStatus,
            'connected_ad_accounts' => ConnectedAdAccount::withoutGlobalScopes()->count(),
        ];
    }

    private function agencies(array $args): array
    {
        $q = User::with('subscription')->role('Agency')->orderByDesc('id')
            ->limit(min(20, max(1, (int) ($args['limit'] ?? 10))));
        if ($term = trim((string) ($args['q'] ?? ''))) {
            $like = '%' . str_replace(['%', '_'], ['\%', '\_'], $term) . '%';
            $q->where(fn ($w) => $w->where('name', 'ilike', $like)->orWhere('email', 'ilike', $like));
        }
        if ($status = trim((string) ($args['status'] ?? ''))) {
            $q->whereHas('subscription', fn ($w) => $w->where('status', $status));
        }

        return ['agencies' => $q->get()->map(fn (User $u) => [
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'account_status' => $u->status,
            'plan' => $u->subscription?->plan,
            'subscription_status' => $u->subscription?->status,
            'period_ends' => $u->subscription?->current_period_end?->toDateString(),
        ])->all()];
    }

    private function agencyDetail(int $id): array
    {
        $u = User::with('subscription')->role('Agency')->find($id);
        if (! $u) {
            return ['error' => 'No agency with that id.'];
        }
        $accounts = ConnectedAdAccount::withoutGlobalScopes()->where('user_id', $u->id)->count();

        return [
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'account_status' => $u->status,
            'joined' => $u->created_at?->toDateString(),
            'plan' => $u->subscription?->plan,
            'subscription_status' => $u->subscription?->status,
            'period_ends' => $u->subscription?->current_period_end?->toDateString(),
            'whatsapp' => $u->subscription?->whatsapp,
            'ad_accounts' => $accounts,
        ];
    }

    private function siteAnalytics(int $days): array
    {
        $days = min(365, max(1, $days));
        $since = now()->subDays($days);
        $base = fn () => DB::table('site_events')->where('created_at', '>=', $since)->where('page', 'welcome');

        return [
            'days' => $days,
            'visitors' => (int) $base()->where('event', 'page_view')->distinct()->count('visitor_id'),
            'page_views' => (int) $base()->where('event', 'page_view')->count(),
            'clicks' => $base()->where('event', 'click')
                ->selectRaw('target, count(*) as c')->groupBy('target')->pluck('c', 'target')
                ->map(fn ($v) => (int) $v)->all(),
            'signups' => (int) User::role('Agency')->where('created_at', '>=', $since)->count(),
        ];
    }
}
