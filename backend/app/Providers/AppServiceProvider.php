<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Requests per minute for each rate-limited surface, keyed by limiter name.
     *
     * @var array<string, int>
     */
    private const RATE_LIMITS = [
        'cron' => 30,
        'invitations-read' => 30,
        'invitations-accept' => 10,
        'portal-read' => 60,
        'portal-approval' => 20,
        'connect-read' => 60,
        'plans-catalog' => 30,
        'suggestions' => 5,
        'reset-password' => 6,
        'google-auth' => 30,
        'site-track' => 60,
        'site-track-forget' => 30,
        'workspace-refresh' => 12,
        'auth-status' => 60,
        'plan-request' => 20,
        'verification-email-verify' => 12,
        'platform-ai-chat' => 20,
        'platform-ai-config' => 10,
        'platform-assistant' => 20,
    ];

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

        // One counter per surface. The numeric form `throttle:30,1` keys its counter on the
        // caller alone, so every route that used it drew from the same bucket: five calls to
        // a rarely used endpoint made an unrelated one answer 429. A named limiter keeps its
        // own key, so a busy route can only spend its own budget.
        foreach (self::RATE_LIMITS as $name => $perMinute) {
            RateLimiter::for($name, fn (Request $request) => Limit::perMinute($perMinute)
                ->by($name.':'.($request->user()?->getAuthIdentifier() ?: $request->ip())));
        }

        // Endpoints that spend the mail budget get three counters instead of one: the
        // caller's IP, the address being written to, and the signed-in account. One
        // caller cannot burn the daily quota, one address cannot be flooded from many
        // IPs, and one account cannot multiply the per-address budget with aliases.
        $emailKey = static fn (Request $request): string => 'email:'.
            sha1(strtolower(trim((string) $request->input('email'))));

        RateLimiter::for('forgot-password', fn (Request $request) => [
            Limit::perMinute(6)->by('forgot-password:ip:'.$request->ip()),
            Limit::perMinutes(10, 3)->by('forgot-password:'.$emailKey($request)),
        ]);

        RateLimiter::for('register', fn (Request $request) => [
            Limit::perMinute(6)->by('register:ip:'.$request->ip()),
            Limit::perHour(5)->by('register:'.$emailKey($request)),
        ]);

        RateLimiter::for('verification-email-send', fn (Request $request) => [
            Limit::perMinute(6)->by('verification-email-send:ip:'.$request->ip()),
            Limit::perMinutes(10, 3)->by('verification-email-send:account:'.($request->user()?->getAuthIdentifier() ?: $request->ip())),
            Limit::perMinutes(10, 3)->by('verification-email-send:'.$emailKey($request)),
        ]);

        // Gmail API mailer: HTTPS only, so it works where SMTP ports are blocked.
        Mail::extend('gmail-api', function (array $config = []) {
            $clientId = (string) ($config['client_id'] ?? '');
            $clientSecret = (string) ($config['client_secret'] ?? '');
            $refreshToken = (string) ($config['refresh_token'] ?? '');

            if ($clientId === '' || $clientSecret === '' || $refreshToken === '') {
                throw new \InvalidArgumentException('The gmail-api mailer needs GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET and GMAIL_REFRESH_TOKEN.');
            }

            return new \App\Services\Mail\GmailApiTransport(
                $clientId,
                $clientSecret,
                $refreshToken,
                $config['from'] ?? config('mail.from.address'),
                (int) ($config['timeout'] ?? 30),
            );
        });

        // Password reset links point at the SPA, which posts token + new password back to the API.
        ResetPassword::createUrlUsing(function ($user, string $token) {
            $base = rtrim(config('services.google.frontend_url', config('app.url')), '/');
            return $base . '/reset-password?token=' . $token . '&email=' . urlencode($user->email);
        });
    }
}
