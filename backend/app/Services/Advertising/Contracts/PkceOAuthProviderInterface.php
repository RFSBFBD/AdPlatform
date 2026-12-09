<?php

namespace App\Services\Advertising\Contracts;

/**
 * A provider whose authorization-code exchange needs the OAuth state.
 *
 * With PKCE the verifier never travels in the redirect: the server keeps it under the
 * state it generated, so the exchange step needs that same state to find it again.
 * The state is already validated by OAuthManager before this is called, so the lookup
 * can never be driven by a value the client invented.
 */
interface PkceOAuthProviderInterface
{
    /**
     * Exchange an authorization code that was issued for a PKCE challenge.
     *
     * @return array{access_token: string, refresh_token: ?string, expires_at: \DateTimeInterface}
     */
    public function handlePkceCallback(string $code, string $redirectUri, string $state): array;
}
