<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(
            \App\Services\Currency\ExchangeRateProviderInterface::class,
            \App\Services\Currency\DatabaseExchangeRateProvider::class
        );
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // 120 requests per minute per user (or per IP when unauthenticated).
        RateLimiter::for('api', fn (Request $request) => Limit::perMinute(120)->by($request->user()?->id ?: $request->ip()));

        // Login: per-IP cap on top of the per-email+IP lockout, so one IP cannot spray many emails.
        RateLimiter::for('login', fn (Request $request) => Limit::perMinute(20)->by('login-ip:'.$request->ip()));

        // Password reset links point at the SPA, which posts token + new password back to the API.
        ResetPassword::createUrlUsing(function ($user, string $token) {
            $base = rtrim(config('services.google.frontend_url', config('app.url')), '/');
            return $base . '/reset-password?token=' . $token . '&email=' . urlencode($user->email);
        });
    }
}
