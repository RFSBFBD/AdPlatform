<?php

namespace App\Services\Social\Connectors;

use App\Exceptions\SocialPublishException;
use App\Models\SocialAccount;
use App\Models\SocialPost;

/**
 * X Posts API v2. The body is checked against the provider's own limit before any request, so a
 * post that is too long fails here instead of being silently truncated by X.
 *
 * @unverified Not run against a live X account. Gated by SOCIAL_ALLOW_UNVERIFIED_CONNECTORS.
 */
class XConnector extends BaseConnector
{
    public function provider(): string
    {
        return 'x';
    }

    public function publish(SocialAccount $account, SocialPost $post): array
    {
        $this->requireConfigured($account);
        $this->requireVerified();

        $limit = (int) (config('social.max_body_length.x') ?? 280);
        if (mb_strlen($post->body) > $limit) {
            throw new SocialPublishException(
                'body_too_long',
                "The post is ".mb_strlen($post->body)." characters and X accepts {$limit}."
            );
        }

        $result = $this->send('https://api.x.com/2/tweets', ['text' => $post->body], $account);
        $id = (string) ($result['data']['id'] ?? '');

        return [
            'provider_post_id' => $id,
            'url' => $id !== '' ? 'https://x.com/i/web/status/'.$id : null,
        ];
    }
}
