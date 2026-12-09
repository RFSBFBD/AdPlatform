<?php

namespace App\Services\Social;

use App\Exceptions\SocialNotConfiguredException;
use App\Services\Social\Connectors\FakeConnector;
use App\Services\Social\Connectors\LinkedInConnector;
use App\Services\Social\Connectors\MetaConnector;
use App\Services\Social\Connectors\SnapchatConnector;
use App\Services\Social\Connectors\TikTokConnector;
use App\Services\Social\Connectors\XConnector;
use App\Services\Social\Contracts\SocialConnector;

/**
 * Resolves a provider name to its adapter. The provider list lives in config/social.php, so an
 * unknown provider is refused here rather than reaching a connector.
 */
class SocialConnectorManager
{
    private const ADAPTERS = [
        'meta' => MetaConnector::class,
        'tiktok' => TikTokConnector::class,
        'snapchat' => SnapchatConnector::class,
        'x' => XConnector::class,
        'linkedin' => LinkedInConnector::class,
    ];

    public function connector(string $provider): SocialConnector
    {
        $provider = strtolower($provider);

        if (! is_array(config('social.providers.'.$provider))) {
            throw new SocialNotConfiguredException("Unknown social provider: {$provider}.");
        }

        if ((string) config('social.providers.'.$provider.'.driver', $provider) === 'fake') {
            return new FakeConnector($provider);
        }

        $adapter = self::ADAPTERS[$provider] ?? null;
        if ($adapter === null) {
            throw new SocialNotConfiguredException("No adapter is registered for {$provider}.");
        }

        return app($adapter);
    }

    /** @return array<string, SocialConnector> */
    public function all(): array
    {
        $out = [];
        foreach (array_keys((array) config('social.providers', [])) as $provider) {
            $out[$provider] = $this->connector($provider);
        }

        return $out;
    }

    /** @return string[] */
    public function providers(): array
    {
        return array_keys((array) config('social.providers', []));
    }
}
