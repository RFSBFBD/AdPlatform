<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\SocialOAuthException;
use App\Http\Controllers\Controller;
use App\Services\Social\SocialAccountPayload;
use App\Services\Social\SocialOAuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The two endpoints that replace hand-carrying a provider token into the platform: one returns the
 * provider's sign-in address, the other finishes the exchange and stores the account.
 */
class SocialOAuthController extends Controller
{
    public function __construct(private SocialOAuthService $oauth)
    {
    }

    public function redirect(Request $request, string $provider): JsonResponse
    {
        $data = $request->validate([
            'redirect_uri' => ['required', 'string', 'max:2048'],
        ]);

        try {
            $result = $this->oauth->authorizationUrl($provider, $request->user()->tenantId(), $data['redirect_uri']);
        } catch (SocialOAuthException $e) {
            return $this->fail($e);
        }

        return response()->json(['success' => true, 'data' => $result]);
    }

    public function callback(Request $request, string $provider): JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:4096'],
            'state' => ['required', 'string', 'max:255'],
            'redirect_uri' => ['required', 'string', 'max:2048'],
        ]);

        try {
            $account = $this->oauth->complete(
                $provider,
                $request->user()->tenantId(),
                $data['code'],
                $data['state'],
                $data['redirect_uri'],
            );
        } catch (SocialOAuthException $e) {
            return $this->fail($e);
        }

        return response()->json([
            'success' => true,
            'data' => ['account' => SocialAccountPayload::from($account)],
        ], 201);
    }

    private function fail(SocialOAuthException $e): JsonResponse
    {
        return response()->json([
            'success' => false,
            'error' => ['code' => $e->reason(), 'message' => $e->getMessage()],
        ], $e->httpStatus());
    }
}
