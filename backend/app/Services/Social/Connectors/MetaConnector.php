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

        $payload = ['message' => $post->body];
        $firstMedia = $post->media[0]['url'] ?? null;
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
}
