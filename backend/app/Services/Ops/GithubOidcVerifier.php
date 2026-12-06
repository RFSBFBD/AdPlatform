<?php

namespace App\Services\Ops;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

/**
 * Verifies the short-lived OIDC token GitHub Actions mints for this workflow.
 *
 * There is no shared secret to configure anywhere: the token is signed by GitHub,
 * so the API only has to trust GitHub's published keys and confirm the token was
 * really issued to this repository's workflow on the main branch. A leaked log
 * line cannot leak a credential, because the credential expires in minutes.
 */
class GithubOidcVerifier
{
    public const AUDIENCE = 'qarrarat-cron';

    public const ISSUER = 'https://token.actions.githubusercontent.com';

    public const REPOSITORY = 'RFSBFBD/AdPlatform';

    public const REF = 'refs/heads/main';

    private const JWKS_URL = self::ISSUER.'/.well-known/jwks';

    private const JWKS_CACHE_KEY = 'github-oidc:jwks';

    private const JWKS_TTL_MINUTES = 360;

    private const CLOCK_SKEW_SECONDS = 60;

    /**
     * Checks the token end to end. The reason is a fixed code from the list below,
     * never the token or a claim value, so it can be logged and returned safely.
     *
     * @return array{ok: bool, reason: string}
     */
    public function verify(string $token): array
    {
        if (! function_exists('openssl_verify')) {
            // Without the openssl extension nothing can be verified, so nothing is allowed.
            return self::result(false, 'openssl_unavailable');
        }

        $parts = explode('.', $token);
        if (count($parts) !== 3) {
            return self::result(false, 'malformed');
        }

        [$encodedHeader, $encodedPayload, $encodedSignature] = $parts;

        $header = json_decode(self::decode($encodedHeader), true);
        $claims = json_decode(self::decode($encodedPayload), true);
        if (! is_array($header) || ! is_array($claims)) {
            return self::result(false, 'malformed');
        }

        if (($header['alg'] ?? '') !== 'RS256') {
            // Refusing anything else is what stops the "alg: none" family of forgeries.
            return self::result(false, 'algorithm');
        }

        $kid = (string) ($header['kid'] ?? '');
        if ($kid === '') {
            return self::result(false, 'missing_key_id');
        }

        $key = $this->key($kid);
        if ($key === null) {
            return self::result(false, 'unknown_key');
        }

        $pem = self::publicKeyPem($key['n'], $key['e']);
        if ($pem === null) {
            return self::result(false, 'unusable_key');
        }

        $signature = self::decode($encodedSignature);
        if ($signature === '') {
            return self::result(false, 'malformed');
        }

        $verified = openssl_verify($encodedHeader.'.'.$encodedPayload, $signature, $pem, OPENSSL_ALGO_SHA256);
        if ($verified !== 1) {
            return self::result(false, 'signature');
        }

        if (($claims['iss'] ?? '') !== self::ISSUER) {
            return self::result(false, 'issuer');
        }

        $audience = $claims['aud'] ?? null;
        $audiences = is_array($audience) ? $audience : [$audience];
        if (! in_array(self::AUDIENCE, $audiences, true)) {
            return self::result(false, 'audience');
        }

        if (($claims['repository'] ?? '') !== self::REPOSITORY) {
            return self::result(false, 'repository');
        }

        if (($claims['ref'] ?? '') !== self::REF) {
            return self::result(false, 'ref');
        }

        $now = time();
        if (! isset($claims['exp']) || ! is_numeric($claims['exp']) || (int) $claims['exp'] < $now - self::CLOCK_SKEW_SECONDS) {
            return self::result(false, 'expired');
        }

        if (isset($claims['nbf']) && is_numeric($claims['nbf']) && (int) $claims['nbf'] > $now + self::CLOCK_SKEW_SECONDS) {
            return self::result(false, 'not_yet_valid');
        }

        return self::result(true, 'ok');
    }

    /** @return array{ok: bool, reason: string} */
    private static function result(bool $ok, string $reason): array
    {
        return ['ok' => $ok, 'reason' => $reason];
    }

    /** @return array{n: string, e: string}|null */
    private function key(string $kid): ?array
    {
        $found = self::pick($this->keys(false), $kid);
        if ($found !== null) {
            return $found;
        }

        // GitHub rotates its signing keys; an unknown id gets one fresh read instead of
        // failing until the cache expires.
        return self::pick($this->keys(true), $kid);
    }

    /**
     * @param  array<int, mixed>  $keys
     * @return array{n: string, e: string}|null
     */
    private static function pick(array $keys, string $kid): ?array
    {
        foreach ($keys as $key) {
            if (! is_array($key) || (string) ($key['kid'] ?? '') !== $kid) {
                continue;
            }
            if (($key['kty'] ?? '') !== 'RSA' || ! is_string($key['n'] ?? null) || ! is_string($key['e'] ?? null)) {
                continue;
            }

            return ['n' => $key['n'], 'e' => $key['e']];
        }

        return null;
    }

    /** @return array<int, mixed> */
    private function keys(bool $fresh): array
    {
        if ($fresh) {
            Cache::forget(self::JWKS_CACHE_KEY);
        }

        $keys = Cache::remember(self::JWKS_CACHE_KEY, now()->addMinutes(self::JWKS_TTL_MINUTES), function () {
            try {
                $response = Http::timeout(10)->acceptJson()->get(self::JWKS_URL);
                $keys = $response->json('keys');

                return is_array($keys) ? $keys : [];
            } catch (\Throwable $e) {
                // A network failure must not cache an empty key set for six hours.
                report($e);

                return [];
            }
        });

        return is_array($keys) ? $keys : [];
    }

    /**
     * Turns a JWK modulus and exponent into the PEM openssl expects. The JWK form is
     * bare integers, so the RSA key and its SubjectPublicKeyInfo wrapper are encoded
     * here: SEQUENCE { INTEGER n, INTEGER e } inside a BIT STRING.
     */
    private static function publicKeyPem(string $modulus, string $exponent): ?string
    {
        $n = self::decode($modulus);
        $e = self::decode($exponent);
        if ($n === '' || $e === '') {
            return null;
        }

        $rsaKey = self::derSequence(self::derInteger($n).self::derInteger($e));
        $algorithm = hex2bin('300d06092a864886f70d0101010500');
        $bitString = "\x03".self::derLength(strlen($rsaKey) + 1)."\x00".$rsaKey;
        $spki = self::derSequence($algorithm.$bitString);

        return "-----BEGIN PUBLIC KEY-----\n".chunk_split(base64_encode($spki), 64, "\n")."-----END PUBLIC KEY-----\n";
    }

    private static function derSequence(string $body): string
    {
        return "\x30".self::derLength(strlen($body)).$body;
    }

    private static function derInteger(string $bytes): string
    {
        $bytes = ltrim($bytes, "\x00");
        if ($bytes === '') {
            $bytes = "\x00";
        }
        // A leading zero keeps a positive integer from reading as negative.
        if (ord($bytes[0]) > 0x7f) {
            $bytes = "\x00".$bytes;
        }

        return "\x02".self::derLength(strlen($bytes)).$bytes;
    }

    private static function derLength(int $length): string
    {
        if ($length < 0x80) {
            return chr($length);
        }

        $bytes = ltrim(pack('N', $length), "\x00");

        return chr(0x80 | strlen($bytes)).$bytes;
    }

    /** base64url to raw bytes; an empty string means it was not valid base64url. */
    private static function decode(string $value): string
    {
        $padded = strtr($value, '-_', '+/');
        $padded .= str_repeat('=', (4 - strlen($padded) % 4) % 4);
        $decoded = base64_decode($padded, true);

        return is_string($decoded) ? $decoded : '';
    }
}
