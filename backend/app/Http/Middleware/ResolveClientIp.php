<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The real client address, without trusting whatever X-Forwarded-For a caller
 * sends. Traffic reaches the app through Cloudflare and then Render's proxy, so
 * the only header trusted is Cloudflare's CF-Connecting-IP, and only when the
 * last hop in the chain is a Cloudflare address. Anything else keeps the socket
 * address, which is shared by the proxy: a spoofed header then buys nothing.
 */
class ResolveClientIp
{
    public function handle(Request $request, Closure $next): Response
    {
        $client = $this->clientIp($request);
        if ($client !== null) {
            $request->server->set('REMOTE_ADDR', $client);
        }

        return $next($request);
    }

    private function clientIp(Request $request): ?string
    {
        $chain = array_values(array_filter(array_map('trim', explode(',', (string) $request->headers->get('X-Forwarded-For', '')))));
        $lastHop = $chain === [] ? '' : (string) end($chain);

        if ($lastHop === '' || ! $this->isCloudflare($lastHop)) {
            return null;
        }

        $candidate = (string) $request->headers->get('CF-Connecting-IP', '');
        if (! filter_var($candidate, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            return null;
        }

        return $candidate;
    }

    /** Cloudflare's published edge ranges, kept in config so they can be updated without a code change. */
    private function isCloudflare(string $ip): bool
    {
        foreach ((array) config('app.cloudflare_proxies', []) as $cidr) {
            if (self::inCidr($ip, (string) $cidr)) {
                return true;
            }
        }

        return false;
    }

    private static function inCidr(string $ip, string $cidr): bool
    {
        [$subnet, $bits] = array_pad(explode('/', $cidr, 2), 2, null);
        $ipBin = @inet_pton($ip);
        $subnetBin = @inet_pton((string) $subnet);
        if ($ipBin === false || $subnetBin === false || strlen($ipBin) !== strlen($subnetBin)) {
            return false;
        }
        $bits = $bits === null ? strlen($ipBin) * 8 : (int) $bits;
        $bytes = intdiv($bits, 8);
        $rem = $bits % 8;

        if ($bytes > 0 && strncmp($ipBin, $subnetBin, $bytes) !== 0) {
            return false;
        }
        if ($rem === 0) {
            return true;
        }
        $mask = chr(0xFF << (8 - $rem) & 0xFF);

        return (($ipBin[$bytes] ?? "\0") & $mask) === (($subnetBin[$bytes] ?? "\0") & $mask);
    }
}
