<?php

namespace App\Http\Middleware;

use App\Models\Client;
use App\Models\Scopes\ClientWorkspaceScope;
use Closure;
use Illuminate\Http\Request;

/** Reads X-Client-Id (or ?client_id=) and limits the request to that client. A client of another user is a 404. */
class ClientWorkspace
{
    public function handle(Request $request, Closure $next)
    {
        $raw = $request->header('X-Client-Id', $request->query('client_id'));
        ClientWorkspaceScope::set(null);
        if ($raw !== null && $raw !== '' && $raw !== 'all') {
            if (! ctype_digit((string) $raw) || ! Client::where('user_id', $request->user()->id)->whereKey((int) $raw)->exists()) {
                abort(404, 'Client not found.');
            }
            ClientWorkspaceScope::set((int) $raw);
        }
        try {
            return $next($request);
        } finally {
            ClientWorkspaceScope::set(null);
        }
    }
}
