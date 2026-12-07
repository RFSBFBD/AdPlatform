<?php

namespace App\Services\Mail;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Symfony\Component\Mime\Message;
use Symfony\Component\Mime\RawMessage;
use Symfony\Component\Mailer\Envelope;
use Symfony\Component\Mailer\SentMessage;
use Symfony\Component\Mailer\Transport\TransportInterface;

/**
 * Sends mail through the Gmail API over HTTPS (port 443), because Render blocks
 * outbound SMTP ports. The account is the one connected with Google: a refresh
 * token with the gmail.send scope is exchanged for an access token, which is
 * cached until shortly before it expires.
 */
class GmailApiTransport implements TransportInterface
{
    private const TOKEN_URL = 'https://oauth2.googleapis.com/token';
    // The plain send endpoint takes the RFC 822 message as base64url in JSON. The
    // /upload variant only accepts multipart bodies and rejects a JSON payload.
    private const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

    public function __construct(
        private readonly string $clientId,
        private readonly string $clientSecret,
        private readonly string $refreshToken,
        private readonly ?string $from = null,
        private readonly int $timeout = 30,
    ) {}

    public function send(RawMessage $message, ?Envelope $envelope = null): ?SentMessage
    {
        $envelope ??= Envelope::create($message);

        // Every send is charged to the daily budget before it leaves, so an abused
        // endpoint cannot spend the provider quota and take verification down with it.
        $recipients = array_map(static fn ($address) => $address->getAddress(), $envelope->getRecipients());
        $quota = app(MailQuotaGuard::class);

        if (! $quota->allows($recipients)) {
            $quota->recordBlocked($recipients);

            throw new RuntimeException('Mail budget for today is spent; send refused.');
        }

        if ($message instanceof Message && $this->from !== null && trim($this->from) !== '' && ! $message->getHeaders()->has('From')) {
            $message->getHeaders()->addMailboxHeader('From', $this->from);
        }

        $response = Http::withToken($this->accessToken())
            ->timeout($this->timeout)
            ->withoutRedirecting()
            ->acceptJson()
            ->post(self::SEND_URL, ['raw' => $this->encode($message->toString())]);

        if ($response->failed()) {
            if (in_array($response->status(), [401, 403], true)) {
                app(\App\Services\Mail\MailHealthGuard::class)->recordFailure('send rejected: HTTP '.$response->status());
            }

            throw new RuntimeException('Gmail API send failed: HTTP ' . $response->status() . ' ' . $response->body());
        }

        $quota->recordSend($recipients);

        return new SentMessage($message, $envelope);
    }

    public function __toString(): string
    {
        return 'gmail-api';
    }

    private function accessToken(): string
    {
        return Cache::remember('mail.gmail-api.access-token', now()->addMinutes(50), function () {
            $res = Http::asForm()
                ->timeout($this->timeout)
                ->withoutRedirecting()
                ->post(self::TOKEN_URL, [
                    'client_id' => $this->clientId,
                    'client_secret' => $this->clientSecret,
                    'refresh_token' => $this->refreshToken,
                    'grant_type' => 'refresh_token',
                ]);

            $token = $res->json('access_token');
            if ($res->failed() || ! is_string($token) || $token === '') {
                $error = (string) ($res->json('error') ?? 'unknown_error');
                app(\App\Services\Mail\MailHealthGuard::class)->recordFailure('token refresh failed: HTTP '.$res->status().' '.$error);

                throw new RuntimeException('Gmail API token refresh failed: HTTP ' . $res->status() . ' ' . $res->body());
            }

            app(\App\Services\Mail\MailHealthGuard::class)->recordRecovery();

            return $token;
        });
    }

    /** Gmail wants the RFC 822 message as base64url without padding. */
    private function encode(string $raw): string
    {
        return rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
    }
}
