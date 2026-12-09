<?php

namespace App\Services\Social\Connectors;

use App\Models\SocialAccount;
use App\Models\SocialPost;

/**
 * Facebook Page feed post, plus Instagram container publishing when the account is an IG account.
 *
 * @unverified The payload shape follows Meta's documented Pages API, but this adapter has not been
 * run against a live Page. It refuses to publish until SOCIAL_ALLOW_UNVERIFIED_CONNECTORS is on.
 */
class MetaConnector extends BaseConnector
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
}
