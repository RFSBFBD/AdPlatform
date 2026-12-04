<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\ReportSchedule;
use App\Services\Alerts\ReportScheduleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Weekly or monthly "report ready" notices per client. Shown in the app only. */
class ReportScheduleController extends Controller
{
    private function client(Request $r, int $id): Client
    {
        $allowed = $r->user()->restrictedClientIds();
        abort_if($allowed !== null && ! in_array($id, $allowed, true), 404);

        return Client::where('user_id', $r->user()->tenantId())->findOrFail($id);
    }

    private function shape(?ReportSchedule $s): ?array
    {
        return $s ? ['frequency' => $s->frequency, 'days' => $s->days, 'active' => $s->active, 'next_run_at' => $s->next_run_at->toIso8601String()] : null;
    }

    public function show(Request $r, int $id): JsonResponse
    {
        return response()->json(['success' => true, 'data' => $this->shape(ReportSchedule::where('client_id', $this->client($r, $id)->id)->first())]);
    }

    public function save(Request $r, int $id): JsonResponse
    {
        $c = $this->client($r, $id);
        $v = $r->validate(['frequency' => 'required|in:weekly,monthly', 'days' => 'required|in:7,30,90']);
        $existing = ReportSchedule::where('client_id', $c->id)->first();
        $keep = $existing && $existing->frequency === $v['frequency'];
        $s = ReportSchedule::updateOrCreate(['client_id' => $c->id], [
            'created_by' => $r->user()->id, 'frequency' => $v['frequency'], 'days' => (int) $v['days'], 'active' => true,
            'next_run_at' => $keep ? $existing->next_run_at : ReportScheduleService::nextRun($v['frequency'], now()),
        ]);

        return response()->json(['success' => true, 'data' => $this->shape($s)]);
    }

    public function destroy(Request $r, int $id): JsonResponse
    {
        ReportSchedule::where('client_id', $this->client($r, $id)->id)->delete();

        return response()->json(['success' => true]);
    }

    /** Unseen "report ready" notices for the clients this user may see. */
    public function notices(Request $r): JsonResponse
    {
        $u = $r->user();
        $q = ReportSchedule::whereIn('client_id', Client::where('user_id', $u->tenantId())->select('id'))->whereNotNull('ready_at')
            ->where(fn ($w) => $w->whereNull('seen_at')->orWhereColumn('seen_at', '<', 'ready_at'));
        if (($allowed = $u->restrictedClientIds()) !== null) {
            $q->whereIn('client_id', $allowed);
        }
        $names = Client::where('user_id', $u->tenantId())->pluck('name', 'id');

        return response()->json(['success' => true, 'data' => $q->orderByDesc('ready_at')->get()->map(fn ($s) => [
            'id' => $s->id, 'client_id' => $s->client_id, 'client' => $names[$s->client_id] ?? '', 'frequency' => $s->frequency, 'days' => $s->days, 'ready_at' => $s->ready_at->toIso8601String(),
        ])->values()]);
    }

    public function seen(Request $r, int $id): JsonResponse
    {
        $u = $r->user();
        $s = ReportSchedule::whereIn('client_id', Client::where('user_id', $u->tenantId())->select('id'))->findOrFail($id);
        $allowed = $u->restrictedClientIds();
        abort_if($allowed !== null && ! in_array((int) $s->client_id, $allowed, true), 404);
        $s->forceFill(['seen_at' => now()])->save();

        return response()->json(['success' => true]);
    }
}
