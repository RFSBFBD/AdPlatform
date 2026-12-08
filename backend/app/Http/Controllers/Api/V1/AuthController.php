<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AgencySubscription;
use App\Models\AuditLog;
use App\Models\DiscountCode;
use App\Models\VerificationCode;
use App\Models\Plan;
use App\Models\TrialClaim;
use App\Models\User;
use App\Services\Billing\TrialEligibility;
use App\Support\PhoneNumber;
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
    /** Failed sign-ins for one address, from any IP, before it is locked. */
    private const ACCOUNT_LOCK_ATTEMPTS = 20;
    /** How long that count (and the lock) lasts from the first failure. */
    private const ACCOUNT_LOCK_MINUTES = 60;

    public function __construct(private readonly VerificationCodeService $codes) {}

    /**
     * Authenticate user and issue Sanctum token.
     */
    public function login(Request $request): JsonResponse
    {
        // Email is case-insensitive: stored lower-cased, looked up the same way.
        $request->merge(['email' => strtolower(trim((string) $request->input('email', '')))]);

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

        // Per-address lock that does not depend on the caller's IP: guesses spread over many
        // IPs still add up against one account. The lock expires by itself.
        $accountKey = 'login:account:' . $request->email;
        if (RateLimiter::tooManyAttempts($accountKey, self::ACCOUNT_LOCK_ATTEMPTS)) {
            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'RATE_LIMIT_EXCEEDED',
                    'message' => 'Too many failed sign-ins for this account. Try again later or reset the password.',
                ],
            ], 429);
        }

        $user = User::whereRaw('lower(email) = ?', [strtolower(trim((string) $request->email))])->first();

        if (! $user) {
            // Spend the same time as a real check so response timing does not reveal which emails exist.
            Hash::check($request->password, '$2y$12$zHUc/11BeIXO21xqr/DPlOIkIflAFQfrW53UmZd7qIN4pJSRblSni');
        }

        if (!$user || !Hash::check($request->password, $user->password)) {
            // Five wrong passwords on one email from one address, then a quarter of
            // an hour before that pair may try again. A real person typing their own
            // password right never reaches five, and the wait is short enough to retry.
            RateLimiter::hit($throttleKey, 900);
            RateLimiter::hit($accountKey, self::ACCOUNT_LOCK_MINUTES * 60);

            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'INVALID_CREDENTIALS',
                    'message' => 'The provided credentials do not match our records.',
                ],
            ], 401);
        }

        if ($user->expireTrialIfPast()) {
            // The trial ran out: the account locks and the owner picks a paid plan,
            // which the platform owner approves.
            $statusToken = $user->createToken('account-status', ['account-status'])->plainTextToken;

            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'TRIAL_EXPIRED',
                    'message' => 'Your free trial has ended. Choose a plan to continue.',
                ],
                'data' => ['status_token' => $statusToken, 'trial_expired' => true],
            ], 403);
        }

        if ($user->trialExpired()) {
            $statusToken = $user->createToken('account-status', ['account-status'])->plainTextToken;

            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'TRIAL_EXPIRED',
                    'message' => 'Your free trial has ended. Choose a plan to continue.',
                ],
                'data' => ['status_token' => $statusToken, 'trial_expired' => true],
            ], 403);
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
        RateLimiter::clear($accountKey);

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
        // Normalise before the unique check, otherwise "A@x.com" slips past the
        // rule for an existing "a@x.com" and the insert fails with a 500.
        $request->merge(['email' => strtolower(trim((string) $request->input('email', '')))]);

        $data = $request->validate([
            'name' => 'required|string|max:120',
            'email' => 'required|email|max:190|unique:users,email',
            'password' => \App\Support\PasswordPolicy::confirmedRules(),
            'whatsapp' => ['required', 'string', 'max:32'],
            'plan' => ['required', 'string', Rule::in(Plan::activeKeys())],
            'billing_interval' => ['nullable', Rule::in(['monthly', 'yearly'])],
            'discount_code' => ['nullable', 'string', 'max:40'],
            'website' => ['nullable', 'string', 'max:190'],
        ]);

        $email = strtolower(trim($data['email']));
        $website = isset($data['website']) ? trim((string) $data['website']) : '';

        $discount = null;
        $discountWarning = null;
        if (! empty($data['discount_code'])) {
            $discount = DiscountCode::findUsable($data['discount_code']);
            if ($discount === null) {
                // A wrong code never blocks the sign-up: the account is created
                // without a discount and the caller gets the reason back.
                $known = DiscountCode::where('code', DiscountCode::normalize((string) $data['discount_code']))->first();
                $discountWarning = $known?->rejectionReason() ?? 'This discount code does not exist.';
            }
        }

        // A country code is mandatory and the number must be valid for that
        // country. No WhatsApp code is sent: the account code goes to email.
        $phone = PhoneNumber::normalize($data['whatsapp']);
        if ($phone === null) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'INVALID_PHONE', 'message' => 'Enter the WhatsApp number with its country code, for example +201055370118.'],
            ], 422);
        }

        // Sign-ups from one address are limited; a refused attempt is kept so the
        // owner can see it in the admin panel instead of guessing why it stopped.
        $ipKey = 'register:ip:' . ($request->ip() ?? '127.0.0.1');
        if (RateLimiter::tooManyAttempts($ipKey, 5)) {
            $seconds = RateLimiter::availableIn($ipKey);
            TrialClaim::create([
                'phone_e164' => $phone,
                'email' => $email,
                'email_domain' => TrialEligibility::emailDomain($email),
                'website_domain' => TrialEligibility::normalizeDomain($website),
                'ip' => $request->ip(),
                'outcome' => TrialClaim::OUTCOME_REJECTED,
                'reason' => TrialClaim::REASON_RATE_LIMITED,
                'reason_detail' => 'Blocked at sign-up by the per-IP rate limit.',
            ]);

            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'RATE_LIMIT_EXCEEDED',
                    'message' => "Too many sign-up attempts. Please try again in {$seconds} seconds.",
                ],
            ], 429);
        }
        RateLimiter::hit($ipKey, 3600);

        // The free trial starts immediately when the company has not had one.
        // A company that already used a trial can still open an account; it just
        // does not get a second trial, and the owner approves the paid plan.
        $wantsTrial = $data['plan'] === Plan::TRIAL_KEY;
        $trial = $wantsTrial
            ? TrialEligibility::check($phone, $email, $website !== '' ? $website : null)
            : ['eligible' => false, 'reasons' => [], 'email_domain' => null, 'website_domain' => null];
        $startsTrial = $wantsTrial && $trial['eligible'];
        $trialDays = max(1, (int) config('platform.trial_days', 3));
        $trialEndsAt = $startsTrial ? now()->addDays($trialDays) : null;

        $user = User::create([
            'name' => $data['name'],
            'email' => $email,
            'password' => Hash::make($data['password']),
            // A trial opens the account only after the email address is confirmed:
            // an unverified address is the cheapest way to farm free trials.
            'status' => 'pending',
        ]);
        $user->assignRole(Role::findOrCreate('Agency', 'web'));

        AgencySubscription::create([
            'user_id' => $user->id,
            'plan' => $data['plan'],
            'status' => $startsTrial ? 'trial' : 'pending',
            'trial_ends_at' => $trialEndsAt,
            'trial_used' => $startsTrial,
            'whatsapp' => $phone,
            'billing_interval' => $data['billing_interval'] ?? 'monthly',
            'discount_code' => $discount?->code,
            'discount_percent' => $discount?->percent,
        ]);

        if ($wantsTrial) {
            TrialClaim::create([
                'user_id' => $user->id,
                'phone_e164' => $phone,
                'email' => TrialEligibility::canonicalEmail($email),
                'email_domain' => $trial['email_domain'],
                'website_domain' => $trial['website_domain'],
                'ip' => $request->ip(),
                'outcome' => $startsTrial ? TrialClaim::OUTCOME_GRANTED : TrialClaim::OUTCOME_REJECTED,
                'reason' => $trial['reasons'][0] ?? null,
                'reason_detail' => $trial['reasons'] === [] ? null : implode(',', $trial['reasons']),
            ]);
        }

        // The account code goes to the email address; there is no WhatsApp code.
        $emailDelivery = null;
        try {
            $emailDelivery = $this->codes->send($email, VerificationCodeService::PURPOSE_SIGNUP, $request->ip());
        } catch (\Throwable $e) {
            report($e);
        }
        $deliveryState = $this->codes->deliveryState();
        $codeWentOut = in_array(($emailDelivery['delivery'] ?? null), ['sent', 'test'], true);

        AuditLog::log('auth.register', $user->id, 'User', (string) $user->id, [
            'email' => $user->email,
            'plan' => $data['plan'],
            'trial_started' => $startsTrial,
            'trial_pending_email' => $startsTrial,
            'trial_rejected_reasons' => $trial['reasons'],
        ]);

        // A refused trial answers exactly like any other sign-up that has to wait for
        // activation, and never names the signal that matched. The reasons used to come
        // back in this response, which let an anonymous caller test a phone number or a
        // company domain and learn whether that company already had a trial. They stay in
        // the trial ledger for the platform owner's panel and in the audit line below.
        return response()->json([
            'success' => true,
            'message' => match (true) {
                ! $codeWentOut => 'The account was created. We could not send the verification email right now, so the platform owner will activate it with you on WhatsApp.',
                $startsTrial => "Confirm the code we sent to your email and your {$trialDays}-day trial starts right away.",
                default => 'The account was created and will stay pending until it is activated.',
            },
            // Only whether mail can leave, never the per-request payload: two
            // sign-ups that differ in what matched must still answer identically.
            'email_delivery' => $deliveryState,
            'trial_started' => $startsTrial,
            'trial_pending_email' => $startsTrial,
            'trial_ends_at' => $trialEndsAt?->toIso8601String(),
            'trial_days' => $trialDays,
            'trial_rejected' => $wantsTrial && ! $startsTrial,
            'trial_reasons' => [],
            'discount_code' => $discount?->code,
            'discount_percent' => $discount?->percent,
            'discount_warning' => $discountWarning,
        ], 201);
    }

    /**
     * A pending account, or one whose trial ran out, picks the plan it wants to buy.
     * The account stays pending: the platform owner approves the paid plan.
     */
    public function requestPlan(Request $request): JsonResponse
    {
        $paidKeys = array_values(array_diff(Plan::activeKeys(), [Plan::TRIAL_KEY]));
        $data = $request->validate(['plan' => ['required', 'string', Rule::in($paidKeys)]]);

        $user = $request->user();
        $sub = AgencySubscription::where('user_id', $user->id)->latest('id')->first();
        if (! $sub) {
            return response()->json(['success' => false, 'error' => ['code' => 'NO_SUBSCRIPTION', 'message' => 'This account has no plan request to update.']], 404);
        }
        if (! in_array($sub->status, ['pending', 'expired'], true)) {
            return response()->json(['success' => false, 'error' => ['code' => 'PLAN_NOT_CHANGEABLE', 'message' => 'This account already has an active plan.']], 422);
        }

        $sub->plan = $data['plan'];
        $sub->status = 'pending';
        $sub->notes = trim((string) $sub->notes . "\nPlan requested: {$data['plan']} on " . now()->toDateTimeString());
        $sub->save();

        AuditLog::log('auth.plan_requested', $user->id, 'User', (string) $user->id, ['plan' => $data['plan']]);

        return response()->json(['success' => true, 'data' => [
            'plan' => $sub->plan,
            'plan_status' => $sub->status,
            'message' => 'Plan request received. The platform owner will activate it after payment on WhatsApp.',
        ]]);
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
