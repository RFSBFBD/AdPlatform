<?php

namespace App\Services\Social\Connectors;

use App\Models\SocialAccount;
use App\Models\SocialPost;

/**
 * Snapchat public profile content.
 *
 * @unverified The Snap content API for public profiles differs from the Ads creative API; confirm
 * the endpoint against the account type before enabling. Gated by SOCIAL_ALLOW_UNVERIFIED_CONNECTORS.
 */
class SnapchatConnector extends BaseConnector
{
    public function provider(): string
    {
        return 'snapchat';
    }

    public function publish(SocialAccount $account, SocialPost $post): array
    {
        $this->requireConfigured($account);
        $this->requireVerified();

        $result = $this->send(
            'https://adsapi.snapchat.com/v1/public_profiles/'.$account->provider_account_id.'/content',
            ['caption' => $post->body, 'media' => $post->media],
            $account
        );

        return [
            'provider_post_id' => (string) ($result['request_id'] ?? ''),
            'url' => null,
        ];
    }
}
