<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Client;
use App\Models\ClientConnectLink;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * One-time connect link per client. The agency shares it; the client opens a plain Arabic page that explains
 * what will be connected and what the agency can and cannot do. The real Facebook/Instagram button arrives with
 * the OAuth phase, so this page never asks for a password or a token.
 */
class ClientConnectController extends Controller
{
    private function client(Request $r, int $id): Client
    {
        $allowed = $r->user()->restrictedClientIds();
        abort_if($allowed !== null && ! in_array($id, $allowed, true), 404);

        return Client::where('user_id', $r->user()->tenantId())->findOrFail($id);
    }

    public function create(Request $r, int $id): JsonResponse
    {
        $client = $this->client($r, $id);
        $v = $r->validate(['expires_in_days' => 'nullable|integer|min:1|max:30']);
        ClientConnectLink::where('client_id', $client->id)->whereNull('revoked_at')->update(['revoked_at' => now()]);
        $token = Str::random(48);
        $link = ClientConnectLink::create(['client_id' => $client->id, 'created_by' => $r->user()->id, 'token_hash' => ClientConnectLink::hash($token), 'expires_at' => now()->addDays($v['expires_in_days'] ?? 7)]);
        AuditLog::log('client.connect_link_created', $r->user()->id, 'Client', (string) $client->id, ['expires_at' => $link->expires_at->toIso8601String()]);

        return response()->json(['success' => true, 'data' => ['token' => $token, 'path' => '/connect/'.$token, 'expires_at' => $link->expires_at->toIso8601String()]], 201);
    }

    public function revoke(Request $r, int $id): JsonResponse
    {
        $client = $this->client($r, $id);
        ClientConnectLink::where('client_id', $client->id)->whereNull('revoked_at')->update(['revoked_at' => now()]);

        return response()->json(['success' => true]);
    }

    /** Agency side: has the client opened the latest link? */
    public function status(Request $r, int $id): JsonResponse
    {
        $client = $this->client($r, $id);
        $l = ClientConnectLink::where('client_id', $client->id)->orderByDesc('id')->first();

        return response()->json(['success' => true, 'data' => $l ? [
            'expires_at' => $l->expires_at->toIso8601String(), 'opened_at' => $l->opened_at?->toIso8601String(),
            'used_at' => $l->used_at?->toIso8601String(), 'revoked' => $l->revoked_at !== null, 'expired' => $l->expires_at->isPast(),
        ] : null]);
    }

    /** Public side. Bad, revoked and expired tokens are told apart only as far as the client needs: expired vs invalid. */
    public function show(string $token): JsonResponse
    {
        $link = strlen($token) === 48 ? ClientConnectLink::where('token_hash', ClientConnectLink::hash($token))->first() : null;
        if (! $link || $link->revoked_at !== null) {
            abort(404);
        }
        if ($link->expires_at->isPast()) {
            return response()->json(['success' => false, 'state' => 'expired'], 410);
        }
        $client = Client::findOrFail($link->client_id);
        $link->forceFill(['opened_at' => $link->opened_at ?? now()])->save();

        return response()->json(['success' => true, 'data' => [
            'client' => $client->name,
            'branding' => \App\Models\AgencyBranding::forClient($client),
            'agency' => User::find($client->user_id)?->name,
            'expires_at' => $link->expires_at->toIso8601String(),
            'connect_available' => false,
        ]]);
    }
}
