<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Mail\VerificationCodeMail;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

/**
 * Temporary, platform-admin-only read-out of the mail path. It reports what
 * Google answers for the refresh token and for a send attempt: status codes and
 * error identifiers only, never a credential.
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

        $out = [
            'mailer' => (string) config('mail.default'),
            'from' => (string) config('mail.from.address'),
            'token' => [
                'status' => $token->status(),
                'error' => $token->json('error'),
                'error_description' => $token->json('error_description'),
                'has_access_token' => is_string($token->json('access_token')) && $token->json('access_token') !== '',
                'scopes' => $token->json('scope'),
            ],
        ];

        try {
            Mail::mailer('gmail-api')->to('nobody@example.invalid')->send(new VerificationCodeMail('000000', 1));
            $out['send'] = ['ok' => true];
        } catch (\Throwable $e) {
            $out['send'] = [
                'ok' => false,
                'class' => class_basename($e),
                'message' => Str::limit($e->getMessage(), 400),
            ];
        }

        return response()->json($out);
    }
}
