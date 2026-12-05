<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Mail\VerificationCodeMail;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

/**
 * Temporary, platform-admin-only read-out of the mail path: what Google answers
 * when the refresh token is exchanged, and what the message bytes look like.
 * It returns status codes and error identifiers only, never a credential.
 */
class MailDiagnosticsController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        if (! $request->user()?->isPlatformAdmin()) {
            abort(404);
        }

        $token = Http::asForm()->timeout(30)->withoutRedirecting()->post('https://oauth2.googleapis.com/token', [
            'client_id' => (string) env('GMAIL_CLIENT_ID'),
            'client_secret' => (string) env('GMAIL_CLIENT_SECRET'),
            'refresh_token' => (string) env('GMAIL_REFRESH_TOKEN'),
            'grant_type' => 'refresh_token',
        ]);

        $mailable = new VerificationCodeMail('123456', 10);
        $message = $mailable->build();
        $raw = $message->toString();
        $headers = [];
        foreach ($message->getHeaders()->all() as $header) {
            $headers[] = $header->getName();
        }

        return response()->json([
            'mailer' => (string) config('mail.default'),
            'token' => [
                'status' => $token->status(),
                'error' => $token->json('error'),
                'error_description' => $token->json('error_description'),
                'has_access_token' => is_string($token->json('access_token')) && $token->json('access_token') !== '',
                'scopes' => $token->json('scope'),
            ],
            'message' => [
                'headers' => $headers,
                'crlf_headers' => str_contains($raw, "\r\n"),
                'bare_lf_headers' => preg_match("/(?<!\r)\n/", $raw) === 1,
                'from' => $message->getHeaders()->get('From')?->getBodyAsString(),
                'base64url_only' => ! preg_match('#[+/=]#', rtrim(strtr(base64_encode($raw), '+/', '-_'), '=')),
                'raw_length' => strlen($raw),
            ],
        ]);
    }
}
