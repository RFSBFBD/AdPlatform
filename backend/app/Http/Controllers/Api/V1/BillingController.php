<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AiCreditEntry;
use App\Services\Billing\AiCredits;
use App\Services\Billing\PlanLimits;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** What the signed-in agency's plan includes and how much of it is used. Read-only. */
class BillingController extends Controller
{
    public function __construct(private PlanLimits $limits, private AiCredits $credits) {}

    public function usage(Request $r): JsonResponse
    {
        $u = $r->user()->tenant()->loadMissing('subscription');
        $key = $this->limits->planKey($u);
        $cfg = $this->limits->config($u);
        $interval = $u->subscription?->billing_interval ?? 'monthly';
        $platforms = $this->limits->platformsUsed($u);

        return response()->json(['success' => true, 'data' => [
            'plan' => $key,
            'label' => $cfg['label'],
            'status' => $u->subscription?->status,
            'billing_interval' => $interval,
            'price_egp' => $this->limits->price($key, $interval),
            'annual_months' => (int) config('platform.annual_months'),
            'extra_workspace_price_egp' => (int) config('platform.extra_workspace_price_egp'),
            'unlimited_owner' => $this->limits->exempt($u),
            'workspaces' => ['used' => $this->limits->workspaceCount($u), 'limit' => $this->limits->workspaceLimit($u), 'extra' => (int) ($u->subscription?->extra_workspaces ?? 0)],
            'platforms' => ['used' => count($platforms), 'limit' => $this->limits->platformLimit($u), 'connected' => $platforms],
            // Seats = the owner's login plus team members and open invitations.
            'seats' => ['limit' => $this->limits->seatLimit($u), 'used' => $this->limits->seatsUsed($u), 'enforced' => ! $this->limits->exempt($u)],
            'viewer_is_member' => $r->user()->isMember(),
            'ai_credits' => $this->credits->summary($u),
        ]]);
    }

    public function creditHistory(Request $r): JsonResponse
    {
        $page = AiCreditEntry::where('user_id', $r->user()->tenantId())->latest('id')->paginate(min(100, max(1, $r->integer('per_page', 25))));

        return response()->json(['success' => true, 'data' => $page->items(), 'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()]]);
    }

    /** Public: the plan table the landing page shows. */
    public function plans(): JsonResponse
    {
        $out = [];
        foreach (config('platform.plans') as $k => $p) {
            if ($k === 'trial' || $k === 'growth') { continue; }
            $out[] = ['key' => $k] + collect($p)->only(['label', 'price_egp', 'workspaces', 'seats', 'platforms', 'ai_credits'])->all()
                + ['yearly_price_egp' => $this->limits->price($k, 'yearly')];
        }

        return response()->json(['success' => true, 'data' => ['plans' => $out, 'annual_months' => (int) config('platform.annual_months'), 'extra_workspace_price_egp' => (int) config('platform.extra_workspace_price_egp')]]);
    }
}
