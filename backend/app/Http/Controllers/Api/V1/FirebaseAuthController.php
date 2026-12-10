<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\User;
use App\Services\Auth\FirebaseAuthClient;
use App\Services\Auth\FirebaseAuthException;
use App\Services\Auth\VerificationCodeService;
use App\Support\PasswordPolicy;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

/**
 * Finishes the two flows Firebase emails for us.
 *
 * Firebase sends the link; the code inside it comes back to this API, which
 * sets the Laravel hash from the input and then puts the derived mirror password
 * back on the Firebase account, because sending the next verification message
 * signs that mirror in.
 */
class FirebaseAuthController extends Controller
{
    public function __construct(
        private readonly FirebaseAuthClient $firebase,
        private readonly VerificationCodeService $codes,
    ) {}

    /**
     * Set a new password from the oobCode in the emailed reset link.
     */
    public function reset(Request $request): JsonResponse
    {
        $data = $request->validate([
            'oobCode' => 'required|string',
            'password' => PasswordPolicy::confirmedRules(),
        ]);

        try {
            $email = $this->firebase->resetPassword($data['oobCode'], $data['password']);
        } catch (FirebaseAuthException $e) {
            throw ValidationException::withMessages([
                'oobCode' => ['This reset link is invalid or has expired. Request a new one.'],
            ]);
        }

        $user = User::where('email', strtolower(trim($email)))->first();

        if (! $user) {
            throw ValidationException::withMessages([
                'oobCode' => ['This reset link is invalid or has expired. Request a new one.'],
            ]);
        }

        $user->forceFill(['password' => Hash::make($data['password'])])->save();
        $user->tokens()->delete();
        AuditLog::log('auth.password_reset.completed', $user->id, 'User', (string) $user->id);

        return response()->json([
            'success' => true,
            'message' => 'Password updated. You can sign in with the new password.',
        ]);
    }

    /**
     * Mark an address verified from the oobCode in the verification link.
     */
    public function verify(Request $request): JsonResponse
    {
        $data = $request->validate(['oobCode' => 'required|string']);

        try {
            $email = $this->firebase->confirmEmail($data['oobCode']);
        } catch (FirebaseAuthException $e) {
            throw ValidationException::withMessages([
                'oobCode' => ['This verification link is invalid or has expired.'],
            ]);
        }

        $user = User::where('email', strtolower(trim($email)))->first();

        if ($user) {
            $wasVerified = $user->email_verified_at !== null;
            $this->codes->activateAfterVerification($user);

            if (! $wasVerified) {
                AuditLog::log('auth.email.verified', $user->id, 'User', (string) $user->id);
            }
        }

        return response()->json(['success' => true, 'message' => 'Email verified.']);
    }
}
