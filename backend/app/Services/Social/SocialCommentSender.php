<?php

namespace App\Services\Social;

use App\Models\SocialComment;
use App\Services\Social\Contracts\SocialCommentReplier;
use RuntimeException;

/**
 * Sends a reply that a person already approved. Two things must be true first: the reply text exists,
 * and the deployment switch for sending replies is on. The second one is off by default, so a reply
 * stays a draft until someone deliberately turns sending on.
 */
class SocialCommentSender
{
    public function __construct(private SocialConnectorManager $connectors) {}

    /** @return array{provider_comment_id: ?string, url: ?string} */
    public function send(SocialComment $comment): array
    {
        if (blank($comment->reply_body)) {
            throw new RuntimeException('no_reply_text');
        }

        if (! config('social.allow_sending_replies')) {
            throw new RuntimeException('sending_disabled');
        }

        $account = $comment->account;

        if ($account === null) {
            throw new RuntimeException('account_missing');
        }

        $connector = $this->connectors->connector($account->provider);

        if (! $connector instanceof SocialCommentReplier) {
            throw new RuntimeException('provider_cannot_reply');
        }

        $result = $connector->replyToComment($account, $comment->provider_comment_id, (string) $comment->reply_body);

        $comment->forceFill([
            'status' => SocialComment::STATUS_ANSWERED,
            'replied_at' => now(),
            'meta' => array_merge((array) $comment->meta, [
                'provider_reply_id' => $result['provider_comment_id'],
                'provider_reply_url' => $result['url'],
            ]),
        ])->save();

        return $result;
    }
}
