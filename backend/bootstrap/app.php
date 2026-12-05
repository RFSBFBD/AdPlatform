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
        // Render terminates TLS at its proxy and forwards the client address; without
        // this every request looks like it came from the proxy, so per-IP limits and
        // the rejected-attempt log would all share one address.
        $middleware->trustProxies(at: '*', headers: Request::HEADER_X_FORWARDED_FOR
            | Request::HEADER_X_FORWARDED_HOST
            | Request::HEADER_X_FORWARDED_PORT
            | Request::HEADER_X_FORWARDED_PROTO);
        $middleware->api(prepend: [\App\Http\Middleware\ApiLocale::class]);
        $middleware->api(append: [\Illuminate\Routing\Middleware\ThrottleRequests::class.':api']);
        $middleware->alias([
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
    })->create();
