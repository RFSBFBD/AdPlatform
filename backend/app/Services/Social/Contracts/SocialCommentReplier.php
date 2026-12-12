<?php

namespace App\Services\Social\Contracts;

use App\Models\SocialAccount;

/**
 * A provider that can post a reply under an existing comment. Separate from SocialConnector so a
 * provider that publishes but cannot answer comments does not have to pretend it can.
 */
interface SocialCommentReplier
{
    /**
     * @return array{provider_comment_id: string, url: ?string}
     *
     * @throws \App\Exceptions\SocialNotConfiguredException when the account or the adapter is not usable
     * @throws \App\Exceptions\SocialPublishException when the provider refuses the reply
     */
    public function replyToComment(SocialAccount $account, string $providerCommentId, string $text): array;
}
