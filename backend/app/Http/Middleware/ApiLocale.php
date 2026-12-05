<?php

namespace App\Http\Middleware;

use App\Support\ApiMessages;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Picks the response language from Accept-Language (ar or en) and translates user-visible API messages to Arabic. */
class ApiLocale
{
    public function handle(Request $request, Closure $next): Response
    {
        $ar = str_starts_with(strtolower(trim((string) $request->header('Accept-Language', ''))), 'ar');
        app()->setLocale($ar ? 'ar' : 'en');
        $response = $next($request);
        if ($ar && $response instanceof JsonResponse) {
            $response->setData(ApiMessages::walk($response->getData(true)));
        }

        return $response;
    }
}
