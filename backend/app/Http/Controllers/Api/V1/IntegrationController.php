<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\ConnectedAdAccount;
use App\Services\Advertising\OAuthManager;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Throwable;

class IntegrationController extends Controller
{
    public function __construct(protected OAuthManager $oauthManager) {}

    /**
     * Get OAuth authorization URL.
     */
    public function getRedirectUrl(Request $request, string $provider): JsonResponse
    {
        $provider = strtolower($provider);
        $request->validate([
            'redirect_uri' => 'nullable|url',
        ]);

        // The default is this API's own callback route: the provider sends the browser there, the code is
        // exchanged on the server, and the app never sees it. A caller may still name a redirect URI, but
        // only one on the exact allow-list.
        $redirectUri = (string) ($request->input('redirect_uri') ?: $this->oauthManager->callbackUrl($provider));

        if ($request->filled('redirect_uri') && !$this->oauthManager->isAllowedRedirectUri($redirectUri)) {
            return $this->redirectNotAllowed();
        }

        try {
            $adapter = $this->oauthManager->getAdapter($provider);
            $state = $this->oauthManager->generateState($provider, $request->user()->tenantId());
            $authUrl = $adapter->getAuthorizationUrl($state, $redirectUri);

            return response()->json([
                'success' => true,
                'data' => [
                    'provider' => $provider,
                    'auth_url' => $authUrl,
                    'state' => $state,
                ],
            ]);
        } catch (Throwable $e) {
            report($e);

            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'OAUTH_REDIRECT_FAILED',
                    'message' => 'The provider connection failed. Check the provider settings and try again.',
                ],
            ], 400);
        }
    }

    /**
     * Where the provider sends the browser back. Public by design, so the user is identified by the
     * signed-in state that was created before the redirect, not by a bearer token the browser would have
     * to carry. The code is exchanged here, server side, and the browser is sent back to the app with a
     * short result flag. Tokens never travel through the app.
     */
    public function handleProviderCallback(Request $request, string $provider)
    {
        $provider = strtolower($provider);
        $frontend = rtrim((string) config('oauth.frontend_url', config('app.url')), '/');
        $back = fn (string $result, string $reason = '') => redirect()->away(
            $frontend.'/accounts?oauth='.$result.'&provider='.urlencode($provider).($reason !== '' ? '&reason='.urlencode($reason) : '')
        );

        $state = (string) $request->query('state', '');
        $payload = $state !== '' ? $this->oauthManager->peekState($state) : null;

        if (!$payload || ($payload['provider'] ?? null) !== $provider) {
            return $back('error', 'state');
        }

        $user = \App\Models\User::find((int) ($payload['user_id'] ?? 0));

        if (!$user) {
            return $back('error', 'state');
        }

        $this->oauthManager->consumeState($state);

        $code = (string) $request->query('code', '');
        $oauthToken = (string) $request->query('oauth_token', '');
        $verifier = (string) $request->query('oauth_verifier', '');

        if ($code === '' && !($provider === 'x' && $oauthToken !== '')) {
            return $back('error', 'denied');
        }

        try {
            $adapter = $this->oauthManager->getAdapter($provider);
            $tokenData = $provider === 'x'
                ? $adapter->complete($state, $oauthToken, $verifier)
                : $adapter->handleOAuthCallback($code, $this->oauthManager->callbackUrl($provider));

            $discovered = $adapter->discoverAccounts($tokenData['access_token']);

            $tokenForCache = array_map(
                fn ($v) => $v instanceof \DateTimeInterface ? $v->format(DATE_ATOM) : $v,
                $tokenData
            );
            Cache::put("discovered_accounts:{$provider}:{$user->tenantId()}", Crypt::encryptString(json_encode([
                'token_data' => $tokenForCache,
                'accounts' => $discovered,
            ], JSON_THROW_ON_ERROR)), 1800);

            return $back('connected');
        } catch (Throwable $e) {
            report($e);

            return $back('error', 'provider');
        }
    }

    /**
     * The accounts the provider listed after a completed handoff, so the app can show what to import.
     * Tokens stay in the cache; this returns the account rows only.
     */
    public function discoveredAccounts(Request $request, string $provider): JsonResponse
    {
        $provider = strtolower($provider);
        $cached = Cache::get("discovered_accounts:{$provider}:{$request->user()->tenantId()}");

        if (is_string($cached)) {
            try {
                $cached = json_decode(Crypt::decryptString($cached), true, 512, JSON_THROW_ON_ERROR);
            } catch (Throwable) {
                $cached = null;
            }
        }

        if (!is_array($cached)) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'NO_DISCOVERY_SESSION', 'message' => 'Connect the platform again: the authorization session has expired.'],
            ], 404);
        }

        return response()->json([
            'success' => true,
            'data' => [
                'provider' => $provider,
                'accounts' => array_values((array) ($cached['accounts'] ?? [])),
            ],
        ]);
    }

    public function connectAccounts(Request $request, string $provider): JsonResponse
    {
        $provider = strtolower($provider);
        $request->validate([
            'selected_account_ids' => 'required|array',
            'selected_account_ids.*' => 'string',
        ]);

        $sessionKey = "discovered_accounts:{$provider}:{$request->user()->tenantId()}";
        $cachedSession = Cache::get($sessionKey);
        if (is_string($cachedSession)) {
            try {
                $cachedSession = json_decode(Crypt::decryptString($cachedSession), true, 512, JSON_THROW_ON_ERROR);
            } catch (Throwable) {
                $cachedSession = null;
            }
        }

        if (!$cachedSession) {
            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'SESSION_EXPIRED',
                    'message' => 'Authorization session has expired. Please re-authenticate.',
                ],
            ], 400);
        }

        try {
            app(\App\Services\Billing\PlanLimits::class)->assertCanUsePlatform($request->user(), $provider);
        } catch (\App\Exceptions\PlanLimitException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage(), 'error' => ['code' => $e->limitCode, 'message' => $e->getMessage()] + $e->details], 422);
        }

        $tokenData = $cachedSession['token_data'];
        $discovered = collect($cachedSession['accounts'])->keyBy('external_account_id');
        $connected = [];

        foreach ($request->selected_account_ids as $accId) {
            $accountMeta = $discovered->get($accId);
            if (!$accountMeta) continue;

            // Currency and timezone are never defaulted: a missing value stops the connect for that account.
            if (empty($accountMeta['currency']) || empty($accountMeta['timezone'])) {
                return response()->json([
                    'success' => false,
                    'error' => [
                        'code' => 'ACCOUNT_METADATA_MISSING',
                        'message' => "The provider did not return a currency or timezone for '{$accountMeta['account_name']}' ({$accId}), so it was not connected. Nothing was assumed.",
                    ],
                ], 422);
            }

            // Prevent account hijacking across tenants (SEC-POST-02). A row that exists at all
            // belongs to someone else until proven otherwise: an unowned legacy row is refused
            // too, so a connect never silently re-assigns an account to a new agency. The reply
            // never says where the account is connected, only that it cannot be connected here.
            $existing = ConnectedAdAccount::withoutGlobalScopes()->where('provider', $provider)
                ->where('external_account_id', $accId)
                ->first();

            if ($existing && $existing->user_id !== $request->user()->tenantId()) {
                return response()->json([
                    'success' => false,
                    'error' => [
                        'code' => 'ACCOUNT_ALREADY_CONNECTED',
                        'message' => "This ad account cannot be connected here.",
                    ],
                ], 403);
            }

            $account = ConnectedAdAccount::withoutGlobalScopes()->updateOrCreate(
                [
                    'provider' => $provider,
                    'external_account_id' => $accId,
                ],
                [
                    'user_id' => $request->user()->tenantId(),
                    'account_name' => $accountMeta['account_name'],
                    'currency' => $accountMeta['currency'],
                    'timezone' => $accountMeta['timezone'],
                    'access_token' => $tokenData['access_token'],
                    'refresh_token' => $tokenData['refresh_token'] ?? null,
                    'token_expires_at' => $tokenData['expires_at'] ?? null,
                    'status' => 'connected',
                    'metadata' => $accountMeta,
                ] + (\App\Models\Scopes\ClientWorkspaceScope::current() !== null ? ['client_id' => \App\Models\Scopes\ClientWorkspaceScope::current()] : [])
            );

            AuditLog::log('ad_account.connected', $request->user()->id, 'ConnectedAdAccount', (string)$account->id, [
                'provider' => $provider,
                'external_account_id' => $accId,
                'account_name' => $account->account_name,
            ]);

            $connected[] = $account->toSafeArray();
        }

        Cache::forget($sessionKey);

        return response()->json([
            'success' => true,
            'message' => "Successfully connected " . count($connected) . " account(s).",
            'data' => $connected,
        ]);
    }

    /**
     * List all connected advertising accounts.
     */
    public function listAccounts(Request $request): JsonResponse
    {
        $query = ConnectedAdAccount::query();

        // Tenancy / User Scoping (SEC-001)
        $query->where('user_id', $request->user()->tenantId());

        if ($request->has('provider')) {
            $query->where('provider', $request->provider);
        }

        $accounts = $query->orderBy('account_name', 'asc')->get();
        $provenance=(new \App\Services\Advertising\SyncProvenance)->forAccounts($accounts);

        return response()->json([
            'success' => true,
            'data' => $accounts->map(fn($a)=>$a->toSafeArray()+['sync_provenance'=>$provenance[$a->id]]),
        ]);
    }

    /**
     * Disconnect an advertising account.
     */
    public function disconnectAccount(Request $request, int $id): JsonResponse
    {
        // Enforce RBAC permission check (SEC-002)
        if (!$request->user()->can('manage-accounts') && !$request->user()->hasAnyRole(['Owner', 'Admin'])) {
            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'UNAUTHORIZED',
                    'message' => 'You do not have permission to disconnect advertising accounts.',
                ],
            ], 403);
        }

        $account = ConnectedAdAccount::findOrFail($id);

        // Enforce tenancy / ownership check (SEC-001 / SEC-POST-03)
        if ($account->user_id !== $request->user()->tenantId()) {
            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'FORBIDDEN',
                    'message' => 'You do not have permission to manage this ad account.',
                ],
            ], 403);
        }

        AuditLog::log('ad_account.disconnected', $request->user()->id, 'ConnectedAdAccount', (string)$account->id, [
            'provider' => $account->provider,
            'external_account_id' => $account->external_account_id,
        ]);

        $account->delete();

        return response()->json([
            'success' => true,
            'message' => "Disconnected account '{$account->account_name}'.",
        ]);
    }

    /** Delivery-only Apple data never enters revenue tables or optimizer. */
    public function appleDeliveryReport(Request $request, int $id): JsonResponse
    {
        $account = ConnectedAdAccount::where('user_id', $request->user()->tenantId())->where('provider', 'apple')->findOrFail($id);
        $data = $request->validate(['start_date' => 'required|date_format:Y-m-d', 'end_date' => 'required|date_format:Y-m-d|after_or_equal:start_date']);
        $result = $this->oauthManager->getAdapter('apple')->deliveryReport($account, $data['start_date'], $data['end_date']);
        unset($result['raw']);
        return response()->json(['success' => true, 'data' => $result]);
    }

    public function xDeliveryReport(Request $request, int $id): JsonResponse
    {
        $account=ConnectedAdAccount::where('user_id',$request->user()->tenantId())->where('provider','x')->findOrFail($id);
        $v=$request->validate(['start_date'=>'required|date_format:Y-m-d','end_date'=>'required|date_format:Y-m-d|after_or_equal:start_date']);
        return response()->json(['success'=>true,'data'=>$this->oauthManager->getAdapter('x')->deliveryReport($account,$v['start_date'],$v['end_date'])]);
    }

    private function redirectNotAllowed(): JsonResponse
    {
        return response()->json([
            'success' => false,
            'error' => [
                'code' => 'REDIRECT_URI_NOT_ALLOWED',
                'message' => 'This redirect URI is not on the server allowlist (OAUTH_ALLOWED_REDIRECT_URIS). It must match what is registered with the provider.',
            ],
        ], 422);
    }
}
