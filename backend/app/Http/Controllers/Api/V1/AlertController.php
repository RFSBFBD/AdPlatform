<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Alert;
use App\Models\AlertRule;
use App\Models\Client;
use App\Services\Alerts\BudgetAlertService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Budget rule per client, the alerts it raised, and a manual "check now". Alerts are stored and shown in the app only. */
class AlertController extends Controller
{
    private function client(Request $r, int $id): Client
    {
        $allowed = $r->user()->restrictedClientIds();
        abort_if($allowed !== null && ! in_array($id, $allowed, true), 404);

        return Client::where('user_id', $r->user()->tenantId())->findOrFail($id);
    }

    public function showRule(Request $r, int $id, BudgetAlertService $svc): JsonResponse
    {
        $c = $this->client($r, $id);
        $rule = AlertRule::where('client_id', $c->id)->first();

        return response()->json(['success' => true, 'data' => $rule ? [
            'monthly_cap' => $rule->monthly_cap, 'currency' => $rule->currency, 'warn_percent' => $rule->warn_percent, 'active' => $rule->active,
            'month_to_date' => $svc->monthToDate($rule),
        ] : null]);
    }

    public function saveRule(Request $r, int $id): JsonResponse
    {
        $c = $this->client($r, $id);
        $v = $r->validate([
            'monthly_cap' => 'required|numeric|gt:0|max:1000000000', 'currency' => 'required|string|size:3|alpha',
            'warn_percent' => 'nullable|integer|min:1|max:99', 'active' => 'nullable|boolean',
        ]);
        $rule = AlertRule::updateOrCreate(['client_id' => $c->id], [
            'created_by' => $r->user()->id, 'monthly_cap' => $v['monthly_cap'], 'currency' => strtoupper($v['currency']),
            'warn_percent' => $v['warn_percent'] ?? 80, 'active' => $v['active'] ?? true,
        ]);

        return response()->json(['success' => true, 'data' => ['monthly_cap' => $rule->monthly_cap, 'currency' => $rule->currency, 'warn_percent' => $rule->warn_percent, 'active' => $rule->active]]);
    }

    public function deleteRule(Request $r, int $id): JsonResponse
    {
        $c = $this->client($r, $id);
        AlertRule::where('client_id', $c->id)->delete();

        return response()->json(['success' => true]);
    }

    public function index(Request $r): JsonResponse
    {
        $u = $r->user();
        $q = Alert::whereIn('client_id', Client::where('user_id', $u->tenantId())->select('id'));
        if (($allowed = $u->restrictedClientIds()) !== null) {
            $q->whereIn('client_id', $allowed);
        }
        $names = Client::where('user_id', $u->tenantId())->pluck('name', 'id');
        $rows = $q->orderByDesc('id')->limit(100)->get();

        return response()->json(['success' => true, 'data' => $rows->map(fn ($a) => [
            'id' => $a->id, 'client_id' => $a->client_id, 'client' => $names[$a->client_id] ?? '', 'kind' => $a->kind, 'period' => $a->period,
            'spend' => $a->spend, 'cap' => $a->cap, 'currency' => $a->currency, 'read' => $a->read_at !== null, 'at' => $a->created_at->toIso8601String(),
        ])->values()]);
    }

    public function markRead(Request $r, int $id): JsonResponse
    {
        $u = $r->user();
        $a = Alert::whereIn('client_id', Client::where('user_id', $u->tenantId())->select('id'))->findOrFail($id);
        $allowed = $u->restrictedClientIds();
        abort_if($allowed !== null && ! in_array((int) $a->client_id, $allowed, true), 404);
        $a->forceFill(['read_at' => now()])->save();

        return response()->json(['success' => true]);
    }

    public function evaluate(Request $r, BudgetAlertService $svc): JsonResponse
    {
        return response()->json(['success' => true, 'data' => ['new_alerts' => count($svc->evaluate($r->user()->tenantId()))]]);
    }
}
