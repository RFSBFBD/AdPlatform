<?php

namespace App\Services\Social\Connectors;

use App\Models\SocialAccount;
use App\Models\SocialPost;
use App\Services\Social\Contracts\SocialCommentReplier;

/**
 * Facebook Page feed post, plus Instagram container publishing when the account is an IG account.
 *
 * @unverified The payload shape follows Meta's documented Pages API, but this adapter has not been
 * run against a live Page. It refuses to publish until SOCIAL_ALLOW_UNVERIFIED_CONNECTORS is on.
 */
class MetaConnector extends BaseConnector implements SocialCommentReplier
{
    public function provider(): string
    {
        return 'meta';
    }

    public function publish(SocialAccount $account, SocialPost $post): array
    {
        $this->requireConfigured($account);
        $this->requireVerified();

        $firstMedia = $post->media[0]['url'] ?? null;

        if ($account->isInstagram()) {
            return $this->publishToInstagram($account, $post, $firstMedia);
        }

        $payload = ['message' => $post->body];
        if ($firstMedia) {
            $payload['link'] = $firstMedia;
        }

        $result = $this->send(
            'https://graph.facebook.com/v21.0/'.$account->provider_account_id.'/feed',
            $payload,
            $account
        );

        $id = (string) ($result['id'] ?? '');

        return [
            'provider_post_id' => $id,
            'url' => $id !== '' ? 'https://www.facebook.com/'.$id : null,
        ];
    }

    /**
     * Answer a comment under a Page post: POST /{comment-id}/comments with the reply text.
     *
     * @unverified Follows Meta's documented comments edge; it refuses until the connector is verified,
     * the same guard publishing uses, so nothing reaches a live Page before that.
     */
    public function replyToComment(SocialAccount $account, string $providerCommentId, string $text): array
    {
        $this->requireConfigured($account);
        $this->requireVerified();

        $result = $this->send(
            'https://graph.facebook.com/v21.0/'.rawurlencode($providerCommentId).'/comments',
            ['message' => $text],
            $account
        );

        $id = (string) ($result['id'] ?? '');

        return [
            'provider_comment_id' => $id,
            'url' => $id !== '' ? 'https://www.facebook.com/'.$id : null,
        ];
    }

    /**
     * Instagram is two calls: create a media container from a public image URL, then publish it.
     * A text-only post cannot exist there, so a post with no image is refused before any request.
     *
     * @return array{provider_post_id: string, url: ?string}
     */
    private function publishToInstagram(SocialAccount $account, SocialPost $post, ?string $image): array
    {
        if (blank($image)) {
            throw new \App\Exceptions\SocialPublishException(
                'media_required',
                'Instagram needs at least one image on the post, and this post has none.'
            );
        }

        // Instagram fetches the image itself, so it must be a public absolute URL, not a storage path.
        if (! str_starts_with($image, 'http://') && ! str_starts_with($image, 'https://')) {
            $image = rtrim((string) config('app.url'), '/').'/'.ltrim($image, '/');
        }

        $container = $this->send(
            'https://graph.facebook.com/v21.0/'.$account->provider_account_id.'/media',
            ['image_url' => $image, 'caption' => $post->body],
            $account
        );

        $creationId = (string) ($container['id'] ?? '');

        if ($creationId === '') {
            throw new \App\Exceptions\SocialPublishException(
                'container_missing',
                'Instagram did not return a media container, so nothing was published.'
            );
        }

        $published = $this->send(
            'https://graph.facebook.com/v21.0/'.$account->provider_account_id.'/media_publish',
            ['creation_id' => $creationId],
            $account
        );

        $id = (string) ($published['id'] ?? '');

        // The permalink cannot be built from the media id, so no link is invented here.
        return ['provider_post_id' => $id, 'url' => null];
    }
}
