<?php

namespace App\Http\Middleware;

use App\Models\Client;
use App\Models\Scopes\ClientWorkspaceScope;
use Closure;
use Illuminate\Http\Request;

/**
 * Reads X-Client-Id (or ?client_id=) and limits the request to that client. A client of another agency is a 404.
 * A team member limited to some clients can only pick those, and with "all" sees only those.
 */
class ClientWorkspace
{
    public function handle(Request $request, Closure $next)
    {
        $user = $request->user();
        $raw = $request->header('X-Client-Id', $request->query('client_id'));
        ClientWorkspaceScope::set(null);
        ClientWorkspaceScope::restrictTo($user->restrictedClientIds());
        if ($raw !== null && $raw !== '' && $raw !== 'all') {
            $allowed = $user->restrictedClientIds();
            if (! ctype_digit((string) $raw)
                || ($allowed !== null && ! in_array((int) $raw, $allowed, true))
                || ! Client::where('user_id', $user->tenantId())->whereKey((int) $raw)->exists()) {
                abort(404, 'Client not found.');
            }
            ClientWorkspaceScope::set((int) $raw);
        }
        try {
            return $next($request);
        } finally {
            ClientWorkspaceScope::set(null);
            ClientWorkspaceScope::restrictTo(null);
        }
    }
}
