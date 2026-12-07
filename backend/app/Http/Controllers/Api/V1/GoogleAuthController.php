<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AgencySubscription;
use App\Models\AuditLog;
use App\Models\DiscountCode;
use App\Models\VerificationCode;
use App\Models\Plan;
use App\Models\User;
use App\Support\PhoneNumber;
use App\Services\Auth\VerificationCodeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Models\Role;

/**
 * Google sign-in for agency owners, without Socialite: plain OAuth2.
 * The callback stashes the issued Sanctum token behind a one-time,
 * 60-second exchange code so the token never travels in a URL.
 */
class GoogleAuthController extends Controller
{
    public function __construct(private readonly VerificationCodeService $codes) {}

    private function configured(): bool
    {
        return (bool) (config('services.google.client_id') && config('services.google.client_secret'));
    }

    /**
     * Return the Google consent URL. The SPA navigates there.
     */
    public function redirect(Request $request): JsonResponse
    {
        if (! $this->configured()) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'GOOGLE_NOT_CONFIGURED', 'message' => 'Google sign-in is not set up yet.'],
            ], 503);
        }

        // The browser that starts the sign-in keeps a random nonce in its own tab and must show
        // it again when it trades the code for a token. Without it, a caller could start a flow
        // with their own Google account and hand the callback link to someone else, who would then
        // end up signed in as the caller (login CSRF). Only the nonce's hash is stored here.
        $nonce = (string) $request->query('nonce', '');
        if (! preg_match('/^[A-Za-z0-9_-]{32,128}$/', $nonce)) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'INVALID_NONCE', 'message' => 'The sign-in request is missing its browser check. Reload the page and try again.'],
            ], 422);
        }

        $state = Str::random(40);
        Cache::put('google_oauth_state:' . $state, ['nonce_hash' => hash('sha256', $nonce)], now()->addMinutes(10));

        $url = 'https://accounts.google.com/o/oauth2/v2/auth?' . http_build_query([
            'client_id' => config('services.google.client_id'),
            'redirect_uri' => config('services.google.redirect'),
            'response_type' => 'code',
            'scope' => 'openid email profile',
            'access_type' => 'online',
            'state' => $state,
        ]);

        return response()->json(['success' => true, 'data' => ['url' => $url]]);
    }

    /**
     * Google sends the user back here. Exchange the code, find or create the
     * owner, then redirect to the SPA with a one-time exchange code.
     */
    public function callback(Request $request): RedirectResponse
    {
        $frontend = rtrim(config('services.google.frontend_url', config('app.url')), '/');
        $fail = fn (string $reason) => redirect($frontend . '/login?google_error=' . $reason);

        if (! $this->configured()) {
            return $fail('not_configured');
        }
        $state = (string) $request->query('state', '');
        $statePayload = $state === '' ? null : Cache::pull('google_oauth_state:' . $state);
        if (! is_array($statePayload) || empty($statePayload['nonce_hash'])) {
            return $fail('bad_state');
        }
        $code = (string) $request->query('code', '');
        if ($code === '') {
            return $fail('no_code');
        }

        $tokenResponse = Http::asForm()->timeout(10)->post('https://oauth2.googleapis.com/token', [
            'client_id' => config('services.google.client_id'),
            'client_secret' => config('services.google.client_secret'),
            'redirect_uri' => config('services.google.redirect'),
            'grant_type' => 'authorization_code',
            'code' => $code,
        ]);
        if (! $tokenResponse->ok() || ! $tokenResponse->json('access_token')) {
            return $fail('token_exchange');
        }

        $profile = Http::withToken($tokenResponse->json('access_token'))
            ->timeout(10)
            ->get('https://openidconnect.googleapis.com/v1/userinfo');
        if (! $profile->ok() || ! $profile->json('email')) {
            return $fail('profile');
        }

        // Google only speaks for the address it verified; anything else is not a login.
        if (! filter_var($profile->json('email_verified'), FILTER_VALIDATE_BOOLEAN)) {
            return $fail('email_not_verified');
        }

        $email = strtolower(trim((string) $profile->json('email')));
        $user = User::whereRaw('lower(email) = ?', [$email])->first();

        // An existing account whose own address was never confirmed is not opened by a
        // Google sign-in: that would be a way into someone else's password account.
        if ($user && $user->email_verified_at === null && $user->status !== 'pending') {
            return $fail('confirm_email_first');
        }
        $isNew = false;

        // A pending account that never confirmed its address may have been opened by someone else
        // with that address and a password only they know (sign-up does not prove the mailbox).
        // Google has just proved the mailbox, so the account becomes the mailbox owner's: the old
        // password is replaced and every session is dropped. The address itself is still confirmed
        // by the normal email code, which is also what starts a free trial.
        if ($user && $user->email_verified_at === null) {
            $user->forceFill(['password' => Str::random(40)])->save();
            $user->tokens()->delete();
            AuditLog::log('auth.google.claimed_unverified', $user->id, 'User', (string) $user->id);
        }

        if (! $user) {
            $isNew = true;
            $user = User::create([
                'name' => (string) ($profile->json('name') ?: strstr($email, '@', true)),
                'email' => $email,
                'password' => Str::random(40),
                'status' => 'pending',
            ]);
            $user->assignRole(Role::findOrCreate('Agency', 'web'));
            // No subscription row yet: the plan and the WhatsApp number are what
            // the complete-profile step has to collect before the owner reviews it.
            AuditLog::log('auth.google.register', $user->id, 'User', (string) $user->id, ['email' => $email]);
        } else {
            AuditLog::log('auth.google.login', $user->id, 'User', (string) $user->id);
        }

        // The mailbox code goes out now, at sign-up, not after the profile form:
        // waiting for the last step is what made it look like no code ever arrived.
        $emailDelivery = null;
        if ($isNew) {
            try {
                $emailDelivery = $this->codes->send(
                    $email,
                    VerificationCodeService::PURPOSE_SIGNUP,
                    $request->ip()
                );
            } catch (ValidationException $e) {
                $emailDelivery = [
                    'delivery' => 'failed',
                    'error' => (string) (collect($e->errors())->flatten()->first() ?? $e->getMessage()),
                ];
            }
        }

        $exchangeCode = Str::random(48);
        Cache::put('google_exchange:' . $exchangeCode, [
            'user_id' => $user->id,
            'is_new' => $isNew,
            'nonce_hash' => $statePayload['nonce_hash'],
            'email_verification' => $emailDelivery,
        ], now()->addSeconds(60));

        return redirect($frontend . '/auth/google?code=' . $exchangeCode);
    }

    /**
     * One-time exchange of the callback code for a Sanctum token.
     */
    public function exchange(Request $request): JsonResponse
    {
        $request->validate(['code' => 'required|string', 'nonce' => 'nullable|string|max:128']);

        $payload = Cache::pull('google_exchange:' . $request->code);
        // The code is spent either way. It only works for the browser that started the sign-in.
        if ($payload && ! hash_equals((string) ($payload['nonce_hash'] ?? ''), hash('sha256', (string) $request->input('nonce', '')))) {
            $payload = null;
        }
        if (! $payload) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'INVALID_EXCHANGE_CODE', 'message' => 'The sign-in link expired. Please try again.'],
            ], 401);
        }

        $user = User::find($payload['user_id']);
        if (! $user) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'INVALID_EXCHANGE_CODE', 'message' => 'The sign-in link expired. Please try again.'],
            ], 401);
        }

        $token = $user->createToken('google-signin')->plainTextToken;
        $gaps = $this->profileGaps($user);

        return response()->json([
            'success' => true,
            'data' => [
                'token' => $token,
                'profile_complete' => $gaps === [],
                'missing' => $gaps,
                'email_verification' => $payload['email_verification'] ?? null,
                'user' => [
                    'id' => $user->id,
                    'uuid' => $user->uuid,
                    'name' => $user->name,
                    'email' => $user->email,
                    'status' => $user->status,
                    'is_platform_admin' => $user->isPlatformAdmin(),
                    'roles' => $user->getRoleNames(),
                    'permissions' => $user->getAllPermissions()->pluck('name'),
                ],
            ],
        ]);
    }

    /**
     * After Google sign-up the owner fills in the missing data
     * (display name, WhatsApp, plan) before the account goes to approval.
     */
    public function completeProfile(Request $request): JsonResponse
    {
        $user = $request->user();

        // Only the details the account is still missing have to arrive: an account
        // that already has a plan keeps it, and the form only shows the gaps.
        $data = $request->validate([
            'name' => 'nullable|string|max:120',
            'whatsapp' => ['nullable', 'string', 'max:32'],
            'plan' => ['nullable', 'string', Rule::in(Plan::activeKeys())],
            'discount_code' => ['nullable', 'string', 'max:40'],
        ]);

        $subscription = AgencySubscription::where('user_id', $user->id)->latest('id')->first();

        $discount = null;
        $discountWarning = null;
        if (! empty($data['discount_code'])) {
            $discount = DiscountCode::findUsable($data['discount_code']);
            if ($discount === null) {
                // A wrong code never blocks the account: it is saved without a discount.
                $known = DiscountCode::where('code', DiscountCode::normalize((string) $data['discount_code']))->first();
                $discountWarning = $known?->rejectionReason() ?? 'This discount code does not exist.';
            }
        }

        $name = trim((string) ($data['name'] ?? $user->name));
        if ($name === '') {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'MISSING_NAME', 'message' => 'Enter the agency name.'],
            ], 422);
        }

        // Same rule as the email signup: a country code is mandatory and the
        // number must be valid for that country. No WhatsApp code is sent.
        $rawPhone = $data['whatsapp'] ?? $subscription?->whatsapp;
        $phone = $rawPhone === null ? null : PhoneNumber::normalize((string) $rawPhone);
        if ($phone === null) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'INVALID_PHONE', 'message' => 'Enter the WhatsApp number with its country code, for example +201055370118.'],
            ], 422);
        }

        // The plan is chosen once, by an account that is not activated yet. After
        // that only the platform owner changes it: a self-service plan edit would
        // let any signed-in account move itself up a plan for free.
        $requestedPlan = $data['plan'] ?? null;
        $planLocked = false;
        $currentPlan = $subscription?->plan;

        if ($requestedPlan !== null) {
            // Only an activated account is locked. A pending one still has a default
            // row from sign-up, and locking on that alone meant a Google sign-up could
            // never take the plan its owner picked on this very form.
            $activated = $user->status === 'active';
            if ($activated) {
                $planLocked = $requestedPlan !== $currentPlan;
                $requestedPlan = null;
            }
        }

        $plan = $requestedPlan ?? $currentPlan;
        if ($plan === null || ! in_array((string) $plan, Plan::activeKeys(), true)) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'MISSING_PLAN', 'message' => 'Choose a plan to continue.'],
            ], 422);
        }

        // A discount rides with the plan choice, once. It is never re-applied to a
        // plan the account already carries, so the counter cannot be inflated.
        $discountApplies = $requestedPlan !== null && $discount !== null && $subscription?->discount_code !== $discount->code;

        $user->forceFill(['name' => $name])->save();

        // A Google sign-up reaches this point without a subscription row, so the
        // owner gets one to review instead of the details being dropped.
        $subscription ??= new AgencySubscription(['user_id' => $user->id, 'status' => 'pending']);

        $subscription->forceFill([
            'whatsapp' => $phone,
            'plan' => $plan,
            'discount_code' => $discountApplies ? $discount?->code : $subscription->discount_code,
            'discount_percent' => $discountApplies ? $discount?->percent : $subscription->discount_percent,
        ])->save();

        AuditLog::log('auth.profile.completed', $user->id, 'User', (string) $user->id, ['plan' => $plan]);

        // A Google sign-up only proves the Google account, so the mailbox itself
        // gets a code before the request reaches the owner for approval.
        $emailDelivery = null;
        if ($user->email_verified_at === null && ! $this->codes->hasLiveCode((string) $user->email)) {
            try {
                $emailDelivery = $this->codes->send(
                    (string) $user->email,
                    VerificationCodeService::PURPOSE_SIGNUP,
                    $request->ip()
                );
            } catch (ValidationException $e) {
                $emailDelivery = [
                    'delivery' => 'failed',
                    'error' => (string) (collect($e->errors())->flatten()->first() ?? $e->getMessage()),
                ];
            }
        }

        // The message follows what actually happened to the code, never the plan for it.
        $deliveryState = $this->codes->deliveryState();
        $codeWentOut = in_array(($emailDelivery['delivery'] ?? null), ['sent', 'test'], true);
        $message = $codeWentOut
            ? 'Profile saved. Confirm the code we sent to your email, and the account stays pending until the owner activates it after payment on WhatsApp.'
            : 'Profile saved, but we could not send the verification code to your email. The account is safe and stays pending: contact the platform owner on WhatsApp to activate it.';

        return response()->json([
            'success' => true,
            'message' => $message,
            'discount_warning' => $discountWarning,
            'data' => [
                'plan' => $plan,
                'plan_locked' => $planLocked,
                'plan_locked_message' => $planLocked
                    ? 'The plan is set by the platform owner after the account is activated.'
                    : null,
                'email_verified' => $user->email_verified_at !== null,
                'email_verification' => $emailDelivery,
                'email_delivery' => $deliveryState,
            ],
        ]);
    }

    /**
     * What a Google account still owes before it can go to the owner for approval:
     * the agency name, the WhatsApp number and the plan. Empty means complete.
     *
     * @return array<int, string>
     */
    private function profileGaps(User $user): array
    {
        $subscription = AgencySubscription::where('user_id', $user->id)->latest('id')->first();
        $gaps = [];

        if ($subscription === null || trim((string) $user->name) === '') {
            // A Google sign-up carries the person's name, not the agency name, and
            // it has no subscription row yet: both have to be collected here.
            $gaps[] = 'name';
        }
        if ($subscription === null || trim((string) $subscription->whatsapp) === '') {
            $gaps[] = 'whatsapp';
        }
        if ($subscription === null || ! in_array((string) $subscription->plan, Plan::activeKeys(), true)) {
            $gaps[] = 'plan';
        }

        return $gaps;
    }
}
