<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Client;
use App\Models\ClientPortalLink;
use App\Models\Scopes\ClientWorkspaceScope;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * Read-only client portal. The agency creates a link per client; the link shows that client's recorded
 * figures only (same numbers and gaps as the dashboard data coverage), with the agency's branding.
 * No account names, ids, tokens or sync errors are exposed, and the link can be revoked at any time.
 */
class ClientPortalController extends Controller
{
    /** Agency side: create a new link (the previous one stops working). The token is shown once. */
    public function create(Request $r, int $id): JsonResponse
    {
        $allowed = $r->user()->restrictedClientIds();
        abort_if($allowed !== null && ! in_array($id, $allowed, true), 404);
        $client = Client::where('user_id', $r->user()->tenantId())->findOrFail($id);
        $v = $r->validate(['expires_in_days' => 'nullable|integer|min:1|max:365']);
        ClientPortalLink::where('client_id', $client->id)->whereNull('revoked_at')->update(['revoked_at' => now()]);
        $token = Str::random(48);
        $link = ClientPortalLink::create([
            'client_id' => $client->id,
            'token_hash' => ClientPortalLink::hash($token),
            'expires_at' => now()->addDays($v['expires_in_days'] ?? 90),
        ]);
        AuditLog::log('client.portal_link_created', $r->user()->id, 'Client', (string) $client->id, ['expires_at' => $link->expires_at->toIso8601String()]);

        return response()->json(['success' => true, 'data' => ['token' => $token, 'path' => '/portal/'.$token, 'expires_at' => $link->expires_at->toIso8601String()]], 201);
    }

    public function revoke(Request $r, int $id): JsonResponse
    {
        $allowed = $r->user()->restrictedClientIds();
        abort_if($allowed !== null && ! in_array($id, $allowed, true), 404);
        $client = Client::where('user_id', $r->user()->tenantId())->findOrFail($id);
        ClientPortalLink::where('client_id', $client->id)->whereNull('revoked_at')->update(['revoked_at' => now()]);
        AuditLog::log('client.portal_link_revoked', $r->user()->id, 'Client', (string) $client->id, []);

        return response()->json(['success' => true]);
    }

    /** Public side. Any bad, expired or revoked token is the same 404. */
    public function show(Request $r, string $token, AnalyticsController $analytics): JsonResponse
    {
        $link = strlen($token) === 48 ? ClientPortalLink::where('token_hash', ClientPortalLink::hash($token))->first() : null;
        if (! $link || $link->revoked_at !== null || $link->expires_at->isPast()) {
            abort(404);
        }
        $client = Client::findOrFail($link->client_id);
        $v = $r->validate(['days' => 'nullable|integer|in:7,30,90']);
        $link->forceFill(['last_used_at' => now()])->save();

        return response()->json(['success' => true, 'data' => self::reportData($client, $v['days'] ?? 30, $analytics)]);
    }

    /** The recorded figures of one client over the last N days (shared by the portal and the Arabic report). */
    public static function reportData(Client $client, int $days, AnalyticsController $analytics): array
    {
        $end = now()->format('Y-m-d');
        $start = now()->subDays($days)->format('Y-m-d');

        ClientWorkspaceScope::set($client->id);
        try {
            $cov = $analytics->coverageFor((int) $client->user_id, $start, $end);
        } finally {
            ClientWorkspaceScope::set(null);
        }

        return [
            'client' => ['name' => $client->name] + \App\Models\AgencyBranding::forClient($client),
            'start_date' => $start, 'end_date' => $end, 'days' => $days,
            'platforms' => self::platformRows($cov),
            'note' => $cov['note'],
        ];
    }

    /** One row per connected platform, same fields for the client report and the workspace-wide one. */
    public static function platformRows(array $cov): \Illuminate\Support\Collection
    {
        return collect($cov['platforms'])->filter(fn ($p) => $p['status'] !== 'not_connected')->map(fn ($p) => [
            'provider' => $p['provider'],
            'status' => $p['status'],
            'days_with_data' => $p['days_with_data'],
            'first_date' => $p['first_date'],
            'last_date' => $p['last_date'],
            'totals_by_currency' => $p['totals_by_currency'],
            'totals_status' => $p['totals_status'],
            'gaps' => $p['gaps'],
        ])->values();
    }
}
