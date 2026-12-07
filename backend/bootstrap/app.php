<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // API clients never get a redirect to an undefined web login route; unauthenticated API calls are a plain 401.
        $middleware->redirectGuestsTo(fn (Request $request) => $request->is('api/*') ? null : '/');
        // The client address is resolved by ResolveClientIp, which trusts Cloudflare's
        // hop only. A blanket trustProxies('*') let any caller open a fresh rate-limit
        // counter by sending its own X-Forwarded-For.
        // Render terminates TLS and forwards the request over plain HTTP, so the app only
        // knows a request was HTTPS from X-Forwarded-Proto. Trust that header (and the host
        // and port that come with it) from the platform's proxy, never X-Forwarded-For: the
        // client address stays ResolveClientIp's job so a caller cannot open a fresh
        // rate-limit counter by sending its own X-Forwarded-For.
        $middleware->trustProxies(at: '*', headers: Request::HEADER_X_FORWARDED_PROTO | Request::HEADER_X_FORWARDED_HOST | Request::HEADER_X_FORWARDED_PORT);
        $middleware->api(prepend: [\App\Http\Middleware\ApiLocale::class, \App\Http\Middleware\ResolveClientIp::class]);
        $middleware->api(append: [\Illuminate\Routing\Middleware\ThrottleRequests::class.':api', \App\Http\Middleware\StampApiErrorCode::class]);
        // Sanctum's ability middleware, aliased here as well: a route that names an
        // unregistered alias answers 500 instead of checking the token's abilities.
        $middleware->append(\App\Http\Middleware\SecurityHeaders::class);

        $middleware->alias([
            'abilities' => \Laravel\Sanctum\Http\Middleware\CheckAbilities::class,
            'ability' => \Laravel\Sanctum\Http\Middleware\CheckForAnyAbility::class,
            'client.workspace' => \App\Http\Middleware\ClientWorkspace::class,
            'active' => \App\Http\Middleware\EnsureUserIsActive::class,
            'platform.admin' => \App\Http\Middleware\EnsurePlatformAdmin::class,
            'role' => \Spatie\Permission\Middleware\RoleMiddleware::class,
            'permission' => \Spatie\Permission\Middleware\PermissionMiddleware::class,
            'role_or_permission' => \Spatie\Permission\Middleware\RoleOrPermissionMiddleware::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // Framework errors answer with the same stable-code envelope the controllers use,
        // so the frontend can translate by code instead of matching English prose.
        $apiError = static function (Request $request, int $status, string $code, string $message, array $extra = []) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return response()->json(array_merge(['code' => $code, 'message' => $message], $extra), $status);
        };

        $exceptions->render(fn (\Illuminate\Auth\AuthenticationException $e, Request $r) => $apiError($r, 401, 'UNAUTHENTICATED', 'Unauthenticated.'));
        $exceptions->render(fn (\Illuminate\Auth\Access\AuthorizationException $e, Request $r) => $apiError($r, 403, 'FORBIDDEN', $e->getMessage() ?: 'This action is unauthorized.'));
        $exceptions->render(fn (\Illuminate\Validation\ValidationException $e, Request $r) => $apiError($r, 422, 'VALIDATION_FAILED', $e->getMessage(), ['errors' => $e->errors()]));
        $exceptions->render(fn (\Symfony\Component\HttpKernel\Exception\NotFoundHttpException $e, Request $r) => $apiError($r, 404, 'NOT_FOUND', 'Not found.'));
        $exceptions->render(fn (\Illuminate\Database\Eloquent\ModelNotFoundException $e, Request $r) => $apiError($r, 404, 'NOT_FOUND', 'Not found.'));
        $exceptions->render(fn (\Illuminate\Http\Exceptions\ThrottleRequestsException $e, Request $r) => $apiError($r, 429, 'RATE_LIMIT_EXCEEDED', 'Too many attempts. Try again in a moment.'));
    })->create();
