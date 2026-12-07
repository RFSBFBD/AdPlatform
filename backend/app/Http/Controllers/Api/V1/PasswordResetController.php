<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\ValidationException;

class PasswordResetController extends Controller
{
    /**
     * Send a password reset link. Always answers the same way so the
     * response never reveals whether an email is registered.
     */
    public function forgot(Request $request): JsonResponse
    {
        $request->validate(['email' => 'required|email']);

        $user = User::where('email', strtolower(trim($request->email)))->first();

        if ($user) {
            // The mail and the admin inbox row happen after the response has gone out.
            // Done inside the request they made a registered address answer roughly two
            // seconds slower than an unknown one, which told a caller which emails exist
            // even though the body was identical.
            app()->terminating(function () use ($user) {
                $user->sendPasswordResetNotification(Password::createToken($user));
                AuditLog::log('auth.password_reset.requested', $user->id, 'User', (string) $user->id);

                if ($user->status === 'active') {
                    \App\Models\AdminInboxItem::create([
                        'type' => \App\Models\AdminInboxItem::TYPE_PASSWORD_RESET_REQUEST,
                        'name' => $user->name,
                        'email' => $user->email,
                        'message' => "Password reset requested for an account with status: {$user->status}.",
                        'status' => \App\Models\AdminInboxItem::STATUS_NEW,
                        'user_id' => $user->id,
                    ]);
                }
            });
        }

        return response()->json([
            'success' => true,
            'message' => 'If that email is registered, a reset link is on its way.',
        ]);
    }

    /**
     * Reset the password with the token from the emailed link.
     */
    public function reset(Request $request): JsonResponse
    {
        $request->validate([
            'token' => 'required|string',
            'email' => 'required|email',
            'password' => ['required', 'string', 'confirmed', \Illuminate\Validation\Rules\Password::defaults()],
        ]);

        $status = Password::reset(
            [
                'email' => strtolower(trim($request->email)),
                'password' => $request->password,
                'password_confirmation' => $request->password_confirmation,
                'token' => $request->token,
            ],
            function (User $user, string $password) {
                $user->forceFill(['password' => $password])->save();
                $user->tokens()->delete();
                // A locked-out owner gets in again by resetting through their mailbox.
                \Illuminate\Support\Facades\RateLimiter::clear('login:account:' . strtolower(trim((string) $user->email)));
                AuditLog::log('auth.password_reset.completed', $user->id, 'User', (string) $user->id);
            }
        );

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages([
                'token' => [__($status)],
            ]);
        }

        return response()->json([
            'success' => true,
            'message' => 'Password updated. You can sign in with the new password.',
        ]);
    }
}
