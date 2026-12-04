<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Client;
use App\Models\ConnectedAdAccount;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Client workspaces: one per agency customer. Every query is limited to the signed-in user's own clients. */
class ClientController extends Controller
{
    private function mine(Request $r, int $id): Client
    {
        return Client::where('user_id', $r->user()->tenantId())->when($r->user()->restrictedClientIds(), fn ($q, $ids) => $q->whereIn('id', $ids))->findOrFail($id);
    }

    private function shape(Client $c, int $accounts): array
    {
        return [
            'id' => $c->id, 'name' => $c->name, 'currency' => $c->currency, 'brand_color' => $c->brand_color,
            'logo_url' => $c->logo_url, 'notes' => $c->notes, 'account_count' => $accounts,
        ];
    }

    public function index(Request $r): JsonResponse
    {
        $clients = Client::where('user_id', $r->user()->tenantId())->when($r->user()->restrictedClientIds(), fn ($q, $ids) => $q->whereIn('id', $ids))->orderBy('name')->get();
        $counts = ConnectedAdAccount::withoutGlobalScopes()->where('user_id', $r->user()->tenantId())->whereNotNull('client_id')
            ->selectRaw('client_id, count(*) as n')->groupBy('client_id')->pluck('n', 'client_id');
        $unassigned = ConnectedAdAccount::withoutGlobalScopes()->where('user_id', $r->user()->tenantId())->whereNull('client_id')->count();

        return response()->json(['success' => true, 'data' => [
            'clients' => $clients->map(fn ($c) => $this->shape($c, (int) ($counts[$c->id] ?? 0)))->values(),
            'unassigned_accounts' => $unassigned,
        ]]);
    }

    private function rules(Request $r, ?int $ignore = null): array
    {
        return [
            'name' => ['required', 'string', 'max:150', Rule::unique('clients', 'name')->where('user_id', $r->user()->tenantId())->ignore($ignore)],
            'currency' => ['nullable', 'string', 'size:3', 'regex:/^[A-Za-z]{3}$/'],
            'brand_color' => ['nullable', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'logo_url' => ['nullable', 'url', 'max:500', 'starts_with:https://'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }

    public function store(Request $r): JsonResponse
    {
        if ($r->user()->isMember()) {
            return response()->json(['success' => false, 'error' => ['code' => 'OWNER_ONLY', 'message' => 'Only the agency owner can create or delete client workspaces.']], 403);
        }
        $v = $r->validate($this->rules($r));
        try {
            app(\App\Services\Billing\PlanLimits::class)->assertCanCreateWorkspace($r->user());
        } catch (\App\Exceptions\PlanLimitException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage(), 'error' => ['code' => $e->limitCode, 'message' => $e->getMessage()] + $e->details], 422);
        }
        if (isset($v['currency'])) { $v['currency'] = strtoupper($v['currency']); }
        $c = Client::create($v + ['user_id' => $r->user()->tenantId()]);
        AuditLog::log('client.created', $r->user()->id, 'Client', (string) $c->id, ['name' => $c->name]);

        return response()->json(['success' => true, 'data' => $this->shape($c, 0)], 201);
    }

    public function update(Request $r, int $id): JsonResponse
    {
        $c = $this->mine($r, $id);
        $v = $r->validate($this->rules($r, $c->id));
        if (isset($v['currency'])) { $v['currency'] = strtoupper($v['currency']); }
        $c->update($v);
        AuditLog::log('client.updated', $r->user()->id, 'Client', (string) $c->id, ['name' => $c->name]);
        $n = ConnectedAdAccount::withoutGlobalScopes()->where('client_id', $c->id)->count();

        return response()->json(['success' => true, 'data' => $this->shape($c, $n)]);
    }

    /** Deleting a client never deletes ad accounts or their data: they simply become unassigned. */
    public function destroy(Request $r, int $id): JsonResponse
    {
        if ($r->user()->isMember()) {
            return response()->json(['success' => false, 'error' => ['code' => 'OWNER_ONLY', 'message' => 'Only the agency owner can create or delete client workspaces.']], 403);
        }
        $c = $this->mine($r, $id);
        ConnectedAdAccount::withoutGlobalScopes()->where('client_id', $c->id)->update(['client_id' => null]);
        $c->delete();
        AuditLog::log('client.deleted', $r->user()->id, 'Client', (string) $id, []);

        return response()->json(['success' => true]);
    }

    /** Replace which of the user's ad accounts belong to this client. Empty list unassigns all of its accounts. */
    public function assignAccounts(Request $r, int $id): JsonResponse
    {
        $c = $this->mine($r, $id);
        $v = $r->validate(['account_ids' => 'present|array|max:200', 'account_ids.*' => 'integer|min:1|distinct']);
        $owned = ConnectedAdAccount::withoutGlobalScopes()->where('user_id', $r->user()->tenantId())->whereIn('id', $v['account_ids'])->pluck('id')->all();
        if (count($owned) !== count($v['account_ids'])) {
            abort(404, 'Account not found.');
        }
        ConnectedAdAccount::withoutGlobalScopes()->where('client_id', $c->id)->whereNotIn('id', $owned ?: [0])->update(['client_id' => null]);
        ConnectedAdAccount::withoutGlobalScopes()->whereIn('id', $owned)->update(['client_id' => $c->id]);
        AuditLog::log('client.accounts_assigned', $r->user()->id, 'Client', (string) $c->id, ['account_ids' => $owned]);

        return response()->json(['success' => true, 'data' => $this->shape($c, count($owned))]);
    }
}
