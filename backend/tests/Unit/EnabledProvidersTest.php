<?php

namespace Tests\Unit;

use App\Services\Advertising\OAuthManager;
use InvalidArgumentException;
use Tests\TestCase;

class EnabledProvidersTest extends TestCase
{
    public function test_default_channels_are_the_five_offered_ones(): void
    {
        config()->set('advertising.enabled_providers', ['meta', 'google', 'tiktok', 'snapchat', 'x']);
        foreach (['meta', 'google', 'tiktok', 'snapchat', 'x'] as $p) {
            $this->assertTrue(OAuthManager::isProviderEnabled($p), $p);
            $this->assertNotNull((new OAuthManager())->getAdapter($p));
        }
        foreach (['amazon', 'apple', 'microsoft', 'linkedin', 'spotify', 'reddit', 'pinterest', 'taboola', 'outbrain', 'walmart'] as $p) {
            $this->assertFalse(OAuthManager::isProviderEnabled($p), $p);
        }
    }

    public function test_hidden_channel_adapter_is_refused(): void
    {
        config()->set('advertising.enabled_providers', ['meta', 'google', 'tiktok', 'snapchat', 'x']);
        $this->expectException(InvalidArgumentException::class);
        (new OAuthManager())->getAdapter('pinterest');
    }

    public function test_all_switches_everything_back_on(): void
    {
        config()->set('advertising.enabled_providers', ['all']);
        $this->assertTrue(OAuthManager::isProviderEnabled('pinterest'));
    }
}
