<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsurePlatformAdmin
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (! $user || ! $user->isPlatformAdmin()) {
            return response()->json([
                'success' => false,
                // A non-owner gets the same answer as a route that does not exist, so the
                // admin surface is not discoverable from a client account.
                'error' => ['code' => 'NOT_FOUND', 'message' => 'Not found.'],
            ], 404);
        }

        return $next($request);
    }
}
