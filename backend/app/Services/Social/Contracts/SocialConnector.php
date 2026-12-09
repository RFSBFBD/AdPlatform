<?php

namespace App\Services\Social\Contracts;

use App\Models\SocialAccount;
use App\Models\SocialPost;

/**
 * Every provider adapter implements this and nothing else. The publishing service never knows
 * which provider it is talking to, so adding a provider is one class plus one config entry.
 */
interface SocialConnector
{
    public function provider(): string;

    /** What this provider can actually do: publish, metrics, and which media kinds it accepts. */
    public function capabilities(): array;

    public function isConfigured(SocialAccount $account): bool;

    /**
     * Publish the post to the account.
     *
     * @return array{provider_post_id: string, url: ?string}
     *
     * @throws \App\Exceptions\SocialNotConfiguredException when the account or the connector is not usable
     * @throws \App\Exceptions\SocialPublishException when the provider refuses the post
     */
    public function publish(SocialAccount $account, SocialPost $post): array;

    /** Engagement numbers for one published post. */
    public function metrics(SocialAccount $account, string $providerPostId): array;
}
