<?php

namespace App\Services\Social\Connectors;

use App\Exceptions\SocialPublishException;
use App\Models\SocialAccount;
use App\Models\SocialPost;
use App\Services\Social\Contracts\SocialConnector;

/**
 * The connector the test suite and local demos use. It talks to nothing: it returns a deterministic
 * id, and it fails on demand so the failure path is exercised the same way as a real refusal.
 *
 * A test selects it with config(['social.providers.<provider>.driver' => 'fake']).
 */
class FakeConnector implements SocialConnector
{
    public function __construct(private readonly string $provider) {}

    public function provider(): string
    {
        return $this->provider;
    }

    public function capabilities(): array
    {
        return ['publish' => true, 'metrics' => true, 'media' => ['image', 'video'], 'notes' => 'fake'];
    }

    public function isConfigured(SocialAccount $account): bool
    {
        return $account->provider === $this->provider && $account->status === SocialAccount::STATUS_CONNECTED;
    }

    public function publish(SocialAccount $account, SocialPost $post): array
    {
        if (! $this->isConfigured($account)) {
            throw \App\Exceptions\SocialNotConfiguredException::missingAccount($this->provider);
        }

        if ($account->handle === 'fail') {
            throw new SocialPublishException('provider_rejected', "{$this->provider} refused the post (fake).");
        }

        $id = 'fake-'.$this->provider.'-'.$post->id;

        return ['provider_post_id' => $id, 'url' => 'https://example.test/'.$id];
    }

    public function metrics(SocialAccount $account, string $providerPostId): array
    {
        return ['impressions' => 0, 'likes' => 0, 'comments' => 0, 'shares' => 0, 'source' => 'fake'];
    }
}
