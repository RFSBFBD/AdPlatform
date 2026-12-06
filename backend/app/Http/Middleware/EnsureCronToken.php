<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Guards the routes the external scheduler calls. Those calls carry no session
 * and no user: the shared token is the only credential, compared in constant
 * time. With no token configured the routes do not exist at all, so an
 * unconfigured deployment cannot be driven from outside.
 */
class EnsureCronToken
{
    public function handle(Request $request, Closure $next): Response
    {
        $expected = (string) env('CRON_TOKEN', '');
        $given = (string) $request->bearerToken();

        if ($expected === '' || strlen($expected) < 32 || ! hash_equals($expected, $given)) {
            abort(404);
        }

        return $next($request);
    }
}
