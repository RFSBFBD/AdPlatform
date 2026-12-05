<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AgencySubscription;
use App\Models\AuditLog;
use App\Models\DiscountCode;
use App\Models\PhoneVerification;
use App\Models\Plan;
use App\Models\User;
use App\Services\Auth\VerificationCodeService;
use Spatie\Permission\Models\Role;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function __construct(private readonly VerificationCodeService $codes) {}

    /**
     * Authenticate user and issue Sanctum token.
     */
    public function login(Request $request): JsonResponse
    {
        $request->validate([
            'email' => 'required|email',
            'password' => 'required|string',
        ]);

        $throttleKey = 'login:' . StrThrottleKey($request->email, $request->ip());

        if (RateLimiter::tooManyAttempts($throttleKey, 5)) {
            $seconds = RateLimiter::availableIn($throttleKey);
            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'RATE_LIMIT_EXCEEDED',
                    'message' => "Too many login attempts. Please try again in {$seconds} seconds.",
                ],
            ], 429);
        }

        $user = User::where('email', $request->email)->first();

        if (! $user) {
            // Spend the same time as a real check so response timing does not reveal which emails exist.
            Hash::check($request->password, '$2y$12$zHUc/11BeIXO21xqr/DPlOIkIflAFQfrW53UmZd7qIN4pJSRblSni');
        }

        if (!$user || !Hash::check($request->password, $user->password)) {
            RateLimiter::hit($throttleKey, 60);

            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'INVALID_CREDENTIALS',
                    'message' => 'The provided credentials do not match our records.',
                ],
            ], 401);
        }

        if ($user->status === 'pending') {
            // A limited token so the waiting page can show where the request stands,
            // without opening the platform to an account the owner has not approved.
            $statusToken = $user->createToken('account-status', ['account-status'])->plainTextToken;

            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'ACCOUNT_PENDING',
                    'message' => 'Your account is pending activation. The platform owner will contact you on WhatsApp.',
                ],
                'data' => ['status_token' => $statusToken],
            ], 403);
        }

        if ($user->status !== 'active') {
            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'ACCOUNT_SUSPENDED',
                    'message' => 'Your account is suspended or inactive. Contact the platform owner on WhatsApp for details.',
                ],
            ], 403);
        }

        if ($user->isMember() && ($user->tenant()->status ?? 'active') !== 'active') {
            return response()->json(['success' => false, 'error' => ['code' => 'ACCOUNT_SUSPENDED', 'message' => 'Your agency account is suspended or inactive. Contact your agency owner.']], 403);
        }

        if ($user->markSubscriptionExpiredIfPastDue()) {
            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'SUBSCRIPTION_EXPIRED',
                    'message' => 'Your subscription period has ended. Contact the platform owner on WhatsApp to renew.',
                ],
            ], 403);
        }

        RateLimiter::clear($throttleKey);

        // Issue token
        $token = $user->createToken('auth_token')->plainTextToken;

        // Log audit trail
        AuditLog::log('auth.login', $user->id, 'User', (string)$user->id, [
            'email' => $user->email,
        ]);

        return response()->json([
            'success' => true,
            'data' => [
                'user' => [
                    'id' => $user->id,
                    'uuid' => $user->uuid,
                    'name' => $user->name,
                    'email' => $user->email,
                    'status' => $user->status,
                    'is_platform_admin' => $user->isPlatformAdmin(),
                    'is_team_member' => $user->isMember(),
                    'roles' => $user->getRoleNames(),
                    'permissions' => $user->getAllPermissions()->pluck('name'),
                ],
                'token' => $token,
                'token_type' => 'Bearer',
            ],
        ]);
    }

    /**
     * Public self-signup: creates a PENDING agency account. No token is issued:
     * the owner activates the account by hand after payment on WhatsApp.
     */
    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'email' => 'required|email|max:190|unique:users,email',
            'password' => 'required|string|min:8|confirmed',
            'whatsapp' => ['required', 'string', 'max:32'],
            'phone_token' => ['required', 'string', 'max:128'],
            'plan' => ['required', 'string', Rule::in(Plan::activeKeys())],
            'billing_interval' => ['nullable', Rule::in(['monthly', 'yearly'])],
            'discount_code' => ['nullable', 'string', 'max:40'],
        ]);

        $discount = null;
        if (! empty($data['discount_code'])) {
            $discount = DiscountCode::findUsable($data['discount_code']);
            if ($discount === null) {
                $known = DiscountCode::where('code', DiscountCode::normalize((string) $data['discount_code']))->first();

                return response()->json([
                    'success' => false,
                    'error' => [
                        'code' => 'INVALID_DISCOUNT_CODE',
                        'message' => $known?->rejectionReason() ?? 'This discount code does not exist.',
                    ],
                ], 422);
            }
        }

        // The number must have been confirmed with the code we sent to it. A
        // well-formed number on its own is not enough.
        $phone = VerificationCodeService::normalizePhone($data['whatsapp']);
        if ($phone === null) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'INVALID_PHONE', 'message' => 'Enter the WhatsApp number with its country code, for example +201055370118.'],
            ], 422);
        }

        if (! $this->codes->consume(PhoneVerification::CHANNEL_WHATSAPP, $phone, $data['phone_token'])) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'PHONE_NOT_VERIFIED', 'message' => 'Verify the WhatsApp number with the code we sent before creating the account.'],
            ], 422);
        }

        $user = User::create([
            'name' => $data['name'],
            'email' => strtolower(trim($data['email'])),
            'password' => Hash::make($data['password']),
            'status' => 'pending',
        ]);
        $user->assignRole(Role::findOrCreate('Agency', 'web'));

        AgencySubscription::create([
            'user_id' => $user->id,
            'plan' => $data['plan'],
            'status' => 'pending',
            'whatsapp' => $phone,
            'whatsapp_verified_at' => now(),
            'billing_interval' => $data['billing_interval'] ?? 'monthly',
            'discount_code' => $discount?->code,
            'discount_percent' => $discount?->percent,
        ]);

        if ($discount !== null) {
            $discount->increment('uses');
        }

        AuditLog::log('auth.register', $user->id, 'User', (string) $user->id, [
            'email' => $user->email,
            'plan' => $data['plan'],
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Registration received. The account stays pending until the owner activates it after payment on WhatsApp.',
        ], 201);
    }

    /**
     * Invalidate current token and log out.
     */
    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user) {
            AuditLog::log('auth.logout', $user->id, 'User', (string)$user->id);
            $user->currentAccessToken()->delete();
        }

        return response()->json([
            'success' => true,
            'message' => 'Successfully logged out.',
        ]);
    }

    /**
     * Get current authenticated user profile.
     */
    public function me(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'success' => true,
            'data' => [
                'id' => $user->id,
                'uuid' => $user->uuid,
                'name' => $user->name,
                'email' => $user->email,
                'status' => $user->status,
                'is_platform_admin' => $user->isPlatformAdmin(),
                'is_team_member' => $user->isMember(),
                'agency_name' => $user->tenant()->name,
                'roles' => $user->getRoleNames(),
                'permissions' => $user->getAllPermissions()->pluck('name'),
                'created_at' => $user->created_at->toIso8601String(),
            ],
        ]);
    }
}

function StrThrottleKey(string $email, ?string $ip): string
{
    return strtolower(trim($email)) . '|' . ($ip ?? '127.0.0.1');
}
