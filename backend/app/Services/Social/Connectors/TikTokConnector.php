<?php

namespace App\Services\Social\Connectors;

use App\Models\SocialAccount;
use App\Models\SocialPost;

/**
 * TikTok Content Posting API (direct post). Video or photo carousel only; text-only posts are
 * refused before any request is made.
 *
 * @unverified Not run against a live TikTok account. Gated by SOCIAL_ALLOW_UNVERIFIED_CONNECTORS.
 */
class TikTokConnector extends BaseConnector
{
    public function provider(): string
    {
        return 'tiktok';
    }

    public function publish(SocialAccount $account, SocialPost $post): array
    {
        $this->requireConfigured($account);
        $this->requireVerified();

        $media = (array) ($post->media ?? []);
        if ($media === []) {
            throw new \App\Exceptions\SocialPublishException(
                'media_required',
                'TikTok has no text-only post: attach a video or photo before publishing.'
            );
        }

        $result = $this->send('https://open.tiktokapis.com/v2/post/publish/content/init/', [
            'post_info' => ['title' => $post->body, 'privacy_level' => 'SELF_ONLY'],
            'source_info' => ['source' => 'PULL_FROM_URL', 'photo_cover_index' => 0, 'photo_images' => array_column($media, 'url')],
            'post_mode' => 'DIRECT_POST',
            'media_type' => 'PHOTO',
        ], $account);

        $id = (string) ($result['data']['publish_id'] ?? '');

        return ['provider_post_id' => $id, 'url' => null];
    }
}
