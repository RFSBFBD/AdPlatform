<?php

namespace App\Http\Middleware;

use App\Services\Ops\GithubOidcVerifier;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;

/**
 * Guards the route the external scheduler calls. The caller presents the
 * short-lived token GitHub Actions minted for this repository's workflow; there
 * is no shared secret to configure or rotate. A rejected call gets a fixed reason
 * code and nothing else: no claims, no token, no internal detail.
 */
class EnsureGithubOidc
{
    public function __construct(private readonly GithubOidcVerifier $verifier) {}

    public function handle(Request $request, Closure $next): Response
    {
        $token = (string) $request->bearerToken();
        if ($token === '') {
            return $this->reject('missing');
        }

        $result = $this->verifier->verify($token);
        if (! $result['ok']) {
            return $this->reject($result['reason']);
        }

        return $next($request);
    }

    private function reject(string $reason): Response
    {
        Log::warning('cron.oidc.rejected', ['reason' => $reason]);

        return response()->json([
            'success' => false,
            'error' => ['code' => 'UNAUTHORIZED', 'reason' => $reason, 'message' => 'Not allowed.'],
        ], 401);
    }
}
