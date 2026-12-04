<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Alert;
use App\Models\AlertRule;
use App\Models\Client;
use App\Services\Alerts\BudgetAlertService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The agency's own view of one client's report (same recorded figures as the portal) plus the client's budget status. */
class ClientReportController extends Controller
{
    public function show(Request $r, int $id, AnalyticsController $analytics, BudgetAlertService $svc): JsonResponse
    {
        $allowed = $r->user()->restrictedClientIds();
        abort_if($allowed !== null && ! in_array($id, $allowed, true), 404);
        $client = Client::where('user_id', $r->user()->tenantId())->findOrFail($id);
        $v = $r->validate(['days' => 'nullable|integer|in:7,30,90']);
        $rule = AlertRule::where('client_id', $client->id)->first();
        $alerts = Alert::where('client_id', $client->id)->where('period', now()->format('Y-m'))->orderBy('id')->get();
        $budget = $rule ? [
            'monthly_cap' => $rule->monthly_cap, 'currency' => $rule->currency, 'warn_percent' => $rule->warn_percent,
            'month_to_date' => $svc->monthToDate($rule),
            'alerts' => $alerts->map(fn ($a) => ['kind' => $a->kind, 'at' => $a->created_at->toIso8601String()])->values(),
        ] : null;

        return response()->json(['success' => true, 'data' => ClientPortalController::reportData($client, $v['days'] ?? 30, $analytics) + ['budget' => $budget]]);
    }
}
