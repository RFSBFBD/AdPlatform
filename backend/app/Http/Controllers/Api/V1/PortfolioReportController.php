<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AgencyBranding;
use App\Models\ConnectedAdAccount;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The workspace's own report: every connected ad account, with no client record needed.
 *
 * Agencies that run their own ads never create a client for themselves, so the per-client
 * report left them with an empty page. The figures are the same recorded ones the client
 * report uses (and the same gaps); only the scope differs. A team member restricted to some
 * clients sees those clients' accounts only, because the account query carries that scope.
 */
class PortfolioReportController extends Controller
{
    public function show(Request $r, AnalyticsController $analytics): JsonResponse
    {
        $v = $r->validate(['days' => 'nullable|integer|in:7,30,90']);
        $days = (int) ($v['days'] ?? 30);
        $tenantId = (int) $r->user()->tenantId();
        $end = now()->format('Y-m-d');
        $start = now()->subDays($days)->format('Y-m-d');

        $cov = $analytics->coverageFor($tenantId, $start, $end);
        $connected = ConnectedAdAccount::where('user_id', $tenantId)->count();
        $brand = AgencyBranding::forOwner($tenantId);
        $name = $brand['agency_name'] ?: (User::find($tenantId)?->name ?? '');

        return response()->json(['success' => true, 'data' => [
            'scope' => 'portfolio',
            'client' => ['name' => $name] + $brand,
            'start_date' => $start,
            'end_date' => $end,
            'days' => $days,
            'connected_accounts' => $connected,
            'platforms' => ClientPortalController::platformRows($cov),
            'note' => $cov['note'],
            'budget' => null,
        ]]);
    }
}
