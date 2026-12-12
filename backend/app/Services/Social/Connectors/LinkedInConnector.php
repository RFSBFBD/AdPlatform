<?php

namespace App\Services\Social\Connectors;

use App\Models\SocialAccount;
use App\Models\SocialPost;

/**
 * LinkedIn organization post through the Posts API.
 *
 * @unverified Not run against a live organization page. Gated by SOCIAL_ALLOW_UNVERIFIED_CONNECTORS.
 */
class LinkedInConnector extends BaseConnector
{
    public function provider(): string
    {
        return 'linkedin';
    }

    public function publish(SocialAccount $account, SocialPost $post): array
    {
        $this->requireConfigured($account);
        $this->requireVerified();

        $result = $this->send('https://api.linkedin.com/rest/posts', [
            'author' => 'urn:li:organization:'.$account->provider_account_id,
            'commentary' => $post->body,
            'visibility' => 'PUBLIC',
            'distribution' => ['feedDistribution' => 'MAIN_FEED'],
            'lifecycleState' => 'PUBLISHED',
        ], $account);

        $id = (string) ($result['id'] ?? '');

        return [
            'provider_post_id' => $id,
            'url' => $id !== '' ? 'https://www.linkedin.com/feed/update/'.$id : null,
        ];
    }
}
