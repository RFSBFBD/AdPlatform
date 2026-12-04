<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ApprovalRequest;
use App\Models\AuditLog;
use App\Models\Client;
use App\Models\ClientPortalLink;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Two-step approvals. Agency side: a member proposes (draft -> submitted), a manager approves internally,
 * then the client approves through the portal link. Every step is logged with who and when.
 * A rejection at either step returns the item to draft with the note. Nothing here publishes anything.
 */
class ApprovalController extends Controller
{
    private function allowedClient(Request $r, int $clientId): Client
    {
        $u = $r->user();
        $allowed = $u->restrictedClientIds();
        abort_if($allowed !== null && ! in_array($clientId, $allowed, true), 404);

        return Client::where('user_id', $u->tenantId())->findOrFail($clientId);
    }

    private function find(Request $r, int $id): ApprovalRequest
    {
        $a = ApprovalRequest::findOrFail($id);
        $this->allowedClient($r, (int) $a->client_id);

        return $a;
    }

    private function present(ApprovalRequest $a, bool $withEvents = true): array
    {
        $out = ['id' => $a->id, 'client_id' => $a->client_id, 'title' => $a->title, 'body' => $a->body, 'status' => $a->status,
            'last_note' => $a->last_note, 'decided_at' => $a->decided_at?->toIso8601String(), 'created_at' => $a->created_at->toIso8601String()];
        if ($withEvents) {
            $out['events'] = $a->events->map(fn ($e) => ['action' => $e->action, 'actor_type' => $e->actor_type, 'actor' => $e->actor_label, 'note' => $e->note, 'at' => $e->created_at->toIso8601String()])->values();
        }

        return $out;
    }

    private function who(Request $r): string
    {
        return $r->user()->name ?: $r->user()->email;
    }

    public function index(Request $r): JsonResponse
    {
        $u = $r->user();
        $q = ApprovalRequest::with('events')->whereIn('client_id', Client::where('user_id', $u->tenantId())->select('id'));
        if (($allowed = $u->restrictedClientIds()) !== null) {
            $q->whereIn('client_id', $allowed);
        }
        if ($r->filled('client_id')) {
            $q->where('client_id', (int) $r->query('client_id'));
        }
        if ($r->filled('status')) {
            $q->where('status', $r->query('status'));
        }

        return response()->json(['success' => true, 'data' => $q->orderByDesc('id')->limit(200)->get()->map(fn ($a) => $this->present($a))->values()]);
    }

    public function store(Request $r): JsonResponse
    {
        $v = $r->validate(['client_id' => 'required|integer', 'title' => 'required|string|max:200', 'body' => 'nullable|string|max:5000']);
        $client = $this->allowedClient($r, (int) $v['client_id']);
        $a = ApprovalRequest::create(['client_id' => $client->id, 'created_by' => $r->user()->id, 'title' => $v['title'], 'body' => $v['body'] ?? null, 'status' => ApprovalRequest::DRAFT]);
        $a->log('created', 'user', $r->user()->id, $this->who($r));

        return response()->json(['success' => true, 'data' => $this->present($a->load('events'))], 201);
    }

    public function update(Request $r, int $id): JsonResponse
    {
        $a = $this->find($r, $id);
        abort_unless($a->status === ApprovalRequest::DRAFT, 422, 'Only a draft can be edited.');
        $v = $r->validate(['title' => 'sometimes|string|max:200', 'body' => 'nullable|string|max:5000']);
        $a->fill($v)->save();
        $a->log('edited', 'user', $r->user()->id, $this->who($r));

        return response()->json(['success' => true, 'data' => $this->present($a->load('events'))]);
    }

    /** Step 0: the proposer sends the draft to a manager. */
    public function submit(Request $r, int $id): JsonResponse
    {
        $a = $this->find($r, $id);
        abort_unless($a->status === ApprovalRequest::DRAFT, 422, 'Only a draft can be submitted.');
        $a->forceFill(['status' => ApprovalRequest::PENDING_INTERNAL, 'last_note' => null])->save();
        $a->log('submitted', 'user', $r->user()->id, $this->who($r));

        return response()->json(['success' => true, 'data' => $this->present($a->load('events'))]);
    }

    /** Step 1: a manager (manage-accounts) approves, which sends it to the client. */
    public function internalApprove(Request $r, int $id): JsonResponse
    {
        $a = $this->find($r, $id);
        abort_unless($a->status === ApprovalRequest::PENDING_INTERNAL, 422, 'This item is not waiting for internal approval.');
        $a->forceFill(['status' => ApprovalRequest::PENDING_CLIENT])->save();
        $a->log('internal_approved', 'user', $r->user()->id, $this->who($r));
        AuditLog::log('approval.internal_approved', $r->user()->id, 'ApprovalRequest', (string) $a->id, []);

        return response()->json(['success' => true, 'data' => $this->present($a->load('events'))]);
    }

    public function internalReject(Request $r, int $id): JsonResponse
    {
        $a = $this->find($r, $id);
        abort_unless($a->status === ApprovalRequest::PENDING_INTERNAL, 422, 'This item is not waiting for internal approval.');
        $v = $r->validate(['note' => 'required|string|max:2000']);
        $a->forceFill(['status' => ApprovalRequest::DRAFT, 'last_note' => $v['note']])->save();
        $a->log('internal_rejected', 'user', $r->user()->id, $this->who($r), $v['note']);

        return response()->json(['success' => true, 'data' => $this->present($a->load('events'))]);
    }

    // ---- Client side (token link, no login) ----

    private function linkClient(string $token): Client
    {
        $link = strlen($token) === 48 ? ClientPortalLink::where('token_hash', ClientPortalLink::hash($token))->first() : null;
        if (! $link || $link->revoked_at !== null || $link->expires_at->isPast()) {
            abort(404);
        }

        return Client::findOrFail($link->client_id);
    }

    public function portalList(string $token): JsonResponse
    {
        $client = $this->linkClient($token);
        $rows = ApprovalRequest::where('client_id', $client->id)->whereIn('status', [ApprovalRequest::PENDING_CLIENT, ApprovalRequest::APPROVED])
            ->orderByDesc('id')->limit(50)->get();

        return response()->json(['success' => true, 'data' => $rows->map(fn ($a) => [
            'id' => $a->id, 'title' => $a->title, 'body' => $a->body, 'status' => $a->status, 'decided_at' => $a->decided_at?->toIso8601String(),
        ])->values()]);
    }

    private function pendingForClient(string $token, int $id): array
    {
        $client = $this->linkClient($token);
        $a = ApprovalRequest::where('client_id', $client->id)->findOrFail($id);
        abort_unless($a->status === ApprovalRequest::PENDING_CLIENT, 422, 'This item is not waiting for your answer.');

        return [$client, $a];
    }

    public function portalApprove(string $token, int $id): JsonResponse
    {
        [$client, $a] = $this->pendingForClient($token, $id);
        $a->forceFill(['status' => ApprovalRequest::APPROVED, 'decided_at' => now()])->save();
        $a->log('client_approved', 'client', null, $client->name);

        return response()->json(['success' => true]);
    }

    public function portalRequestChanges(Request $r, string $token, int $id): JsonResponse
    {
        [$client, $a] = $this->pendingForClient($token, $id);
        $v = $r->validate(['note' => 'required|string|max:2000']);
        $a->forceFill(['status' => ApprovalRequest::DRAFT, 'last_note' => $v['note']])->save();
        $a->log('client_changes_requested', 'client', null, $client->name, $v['note']);

        return response()->json(['success' => true]);
    }
}
