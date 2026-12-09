<?php

namespace App\Services\Social;

use App\Exceptions\SocialNotConfiguredException;
use App\Exceptions\SocialPublishException;
use App\Models\SocialPost;
use App\Models\SocialPostTarget;
use App\Models\SocialPublishEvent;
use App\Models\User;
use Throwable;

/**
 * The only place a post's status changes. It keeps three promises:
 * a post with no human approval does not go out unless autopublish is deliberately on; every
 * target records its own outcome; and every step lands in social_publish_events.
 */
class SocialPublishingService
{
    public function __construct(private readonly SocialConnectorManager $connectors) {}

    public function approve(SocialPost $post, User $actor): SocialPost
    {
        if ($post->status === SocialPost::STATUS_PUBLISHED) {
            throw new SocialPublishException('already_published', 'This post is already published.');
        }

        $post->forceFill([
            'status' => SocialPost::STATUS_APPROVED,
            'approved_by' => $actor->id,
            'approved_at' => now(),
        ])->save();

        $this->record($post, 'approved', ['by' => $actor->id]);

        return $post->fresh(['targets', 'events']);
    }

    public function publish(SocialPost $post, ?User $actor = null): SocialPost
    {
        $this->assertMayPublish($post);

        $targets = $post->targets()->get();
        if ($targets->isEmpty()) {
            throw new SocialPublishException('no_targets', 'Choose at least one connected account before publishing.');
        }

        $post->forceFill(['status' => SocialPost::STATUS_PUBLISHING])->save();
        $this->record($post, 'publish_started', ['targets' => $targets->count()], $actor);

        $published = 0;
        $failed = 0;

        foreach ($targets as $target) {
            $account = $target->account;

            if ($account === null) {
                $this->failTarget($post, $target, 'account_missing', 'The connected account no longer exists.', $actor);
                $failed++;

                continue;
            }

            try {
                $connector = $this->connectors->connector((string) $target->provider);
                $result = $connector->publish($account, $post);

                $target->forceFill([
                    'status' => SocialPostTarget::STATUS_PUBLISHED,
                    'provider_post_id' => $result['provider_post_id'] ?? null,
                    'url' => $result['url'] ?? null,
                    'error' => null,
                    'published_at' => now(),
                ])->save();

                $this->record($post, 'target_published', [
                    'provider' => $target->provider,
                    'provider_post_id' => $result['provider_post_id'] ?? null,
                ], $actor, $target);

                $published++;
            } catch (SocialNotConfiguredException $e) {
                $this->failTarget($post, $target, 'connector_not_configured', $e->getMessage(), $actor);
                $failed++;
            } catch (SocialPublishException $e) {
                $this->failTarget($post, $target, $e->reason, $e->getMessage(), $actor);
                $failed++;
            } catch (Throwable $e) {
                // The message of an unexpected failure can carry request details, so it is not stored.
                $this->failTarget($post, $target, 'unexpected_error', 'The connector failed unexpectedly.', $actor);
                $failed++;
            }
        }

        $status = match (true) {
            $published > 0 && $failed === 0 => SocialPost::STATUS_PUBLISHED,
            $published > 0 => SocialPost::STATUS_PARTIAL,
            default => SocialPost::STATUS_FAILED,
        };

        $post->forceFill([
            'status' => $status,
            'published_at' => $published > 0 ? now() : $post->published_at,
        ])->save();

        $this->record($post, 'publish_finished', [
            'published' => $published,
            'failed' => $failed,
            'status' => $status,
        ], $actor);

        return $post->fresh(['targets', 'events']);
    }

    private function assertMayPublish(SocialPost $post): void
    {
        if ($post->status === SocialPost::STATUS_PUBLISHING) {
            throw new SocialPublishException('already_publishing', 'This post is already being published.');
        }

        if ($post->status === SocialPost::STATUS_PUBLISHED) {
            throw new SocialPublishException('already_published', 'This post is already published.');
        }

        if ($post->ai_mode === SocialPost::AI_AUTOPUBLISH) {
            if (! config('social.allow_autopublish')) {
                throw new SocialPublishException(
                    'autopublish_disabled',
                    'Autopublish is switched off for this deployment, so this post needs a person to approve it.'
                );
            }

            return;
        }

        if (! $post->isApproved()) {
            throw new SocialPublishException(
                'approval_required',
                'This post has not been approved by a person yet. Approve it first, or switch the post to autopublish on purpose.'
            );
        }
    }

    private function failTarget(SocialPost $post, SocialPostTarget $target, string $reason, string $message, ?User $actor): void
    {
        $target->forceFill([
            'status' => SocialPostTarget::STATUS_FAILED,
            'error' => $message,
        ])->save();

        $this->record($post, 'target_failed', [
            'provider' => $target->provider,
            'reason' => $reason,
        ], $actor, $target);
    }

    private function record(SocialPost $post, string $event, array $detail = [], ?User $actor = null, ?SocialPostTarget $target = null): void
    {
        SocialPublishEvent::create([
            'post_id' => $post->id,
            'target_id' => $target?->id,
            'event' => $event,
            'detail' => $detail,
            'actor' => $actor?->email,
        ]);
    }
}
