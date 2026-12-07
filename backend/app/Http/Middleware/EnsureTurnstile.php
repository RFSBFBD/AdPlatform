<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Cloudflare Turnstile on the endpoints that spend the mail budget.
 *
 * With no secret configured the check is skipped, so local and test
 * environments are unchanged. With a secret, a request without a valid token
 * is rejected before the controller runs, so a script cannot ask for password
 * reset emails for thousands of addresses.
 */
class EnsureTurnstile
{
    public function handle(Request $request, Closure $next): Response
    {
        $secret = (string) config('mail_guard.captcha.secret', '');

        if ($secret === '') {
            return $next($request);
        }

        $field = (string) config('mail_guard.captcha.field', 'cf-turnstile-response');
        $token = (string) ($request->input($field) ?: $request->header('X-Turnstile-Token', ''));

        if (trim($token) === '') {
            throw ValidationException::withMessages([
                'captcha' => ['Please complete the verification challenge and try again.'],
            ]);
        }

        $response = Http::asForm()
            ->timeout((int) config('mail_guard.captcha.timeout', 5))
            ->post((string) config('mail_guard.captcha.verify_url'), [
                'secret' => $secret,
                'response' => $token,
                'remoteip' => $request->ip(),
            ]);

        if (! $response->ok() || $response->json('success') !== true) {
            Log::warning('captcha.rejected', ['status' => $response->status()]);

            throw ValidationException::withMessages([
                'captcha' => ['The verification challenge failed. Please try again.'],
            ]);
        }

        return $next($request);
    }
}
