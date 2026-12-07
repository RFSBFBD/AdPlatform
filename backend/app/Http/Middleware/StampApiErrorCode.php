<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Every API error carries a stable machine code.
 *
 * The frontend translates the code; the English message stays as the fallback for
 * clients that do not know the code yet. Controllers that already send
 * error.code keep it; anything else gets a status-derived code here, so a caller
 * never has to match on prose.
 */
class StampApiErrorCode
{
    /** Status-derived codes for framework errors that have no explicit code. */
    private const BY_STATUS = [
        400 => 'BAD_REQUEST',
        401 => 'UNAUTHENTICATED',
        403 => 'FORBIDDEN',
        404 => 'NOT_FOUND',
        405 => 'METHOD_NOT_ALLOWED',
        409 => 'CONFLICT',
        419 => 'SESSION_EXPIRED',
        422 => 'VALIDATION_FAILED',
        429 => 'RATE_LIMIT_EXCEEDED',
        500 => 'SERVER_ERROR',
        503 => 'SERVICE_UNAVAILABLE',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        if (! $request->is('api/*') || $response->getStatusCode() < 400) {
            return $response;
        }
        if (! $response instanceof JsonResponse) {
            return $response;
        }

        $data = $response->getData(true);
        if (! is_array($data)) {
            return $response;
        }

        $code = $data['code'] ?? null;
        if (! is_string($code) || $code === '') {
            $nested = $data['error']['code'] ?? null;
            $code = is_string($nested) && $nested !== ''
                ? $nested
                : (self::BY_STATUS[$response->getStatusCode()] ?? 'HTTP_'.$response->getStatusCode());
            $data['code'] = $code;
        }

        if (! isset($data['message']) || ! is_string($data['message']) || $data['message'] === '') {
            $nestedMessage = $data['error']['message'] ?? null;
            $data['message'] = is_string($nestedMessage) && $nestedMessage !== '' ? $nestedMessage : 'Request failed.';
        }

        $response->setData($data);

        return $response;
    }
}
