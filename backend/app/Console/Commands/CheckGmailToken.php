<?php

namespace App\Console\Commands;

use App\Services\Mail\MailHealthGuard;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

/**
 * Proves the Gmail API refresh token still works, so a revoked token shows up as
 * an error in the log and an item in the owner's inbox instead of a signup that
 * silently never gets its code.
 */
class CheckGmailToken extends Command
{
    protected $signature = 'mail:check-token';

    protected $description = 'Checks the Gmail API refresh token used for verification and reset email';

    public function handle(MailHealthGuard $guard): int
    {
        $config = (array) config('mail.mailers.gmail-api', []);
        $clientId = (string) ($config['client_id'] ?? '');
        $clientSecret = (string) ($config['client_secret'] ?? '');
        $refreshToken = (string) ($config['refresh_token'] ?? '');

        if ($clientId === '' || $clientSecret === '' || $refreshToken === '') {
            $this->warn('The gmail-api mailer is not configured; nothing to check.');

            return self::SUCCESS;
        }

        $response = Http::asForm()
            ->timeout(20)
            ->withoutRedirecting()
            ->post('https://oauth2.googleapis.com/token', [
                'client_id' => $clientId,
                'client_secret' => $clientSecret,
                'refresh_token' => $refreshToken,
                'grant_type' => 'refresh_token',
            ]);

        $token = $response->json('access_token');
        if ($response->failed() || ! is_string($token) || $token === '') {
            $error = (string) ($response->json('error') ?? 'unknown_error');
            $guard->recordFailure('token check failed: HTTP '.$response->status().' '.$error);

            $this->error('Gmail token check failed: '.$error);

            return self::FAILURE;
        }

        // The cached access token may be the one that just failed; drop it so the
        // next send starts clean.
        Cache::forget('mail.gmail-api.access-token');
        $guard->recordRecovery();

        $this->info('Gmail token is valid.');

        return self::SUCCESS;
    }
}
