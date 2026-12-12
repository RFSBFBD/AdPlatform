<?php

namespace Tests\Feature;

use App\Models\SocialAccount;
use App\Models\SocialPost;
use App\Models\SocialPostTarget;
use App\Models\User;
use App\Services\Social\SocialPublishingService;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * The real Meta publish path, against a faked Graph API. Nothing here touches a live Page: the adapter
 * refuses until SOCIAL_ALLOW_UNVERIFIED_CONNECTORS is on, and these tests turn it on deliberately.
 */
class SocialMetaPublishTest extends TestCase
{
    use DatabaseTransactions;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder)->run();
        $this->owner = User::factory()->create();
        $this->owner->assignRole('Owner');
    }

    private function account(string $type): SocialAccount
    {
        return SocialAccount::create([
            'user_id' => $this->owner->tenantId(),
            'provider' => 'meta',
            'account_type' => $type,
            'provider_account_id' => $type === SocialAccount::ACCOUNT_INSTAGRAM ? 'ig-555' : 'page-555',
            'name' => $type === SocialAccount::ACCOUNT_INSTAGRAM ? 'قرارات على انستجرام' : 'صفحة قرارات',
            'access_token' => 'page-token',
            'status' => SocialAccount::STATUS_CONNECTED,
        ]);
    }

    private function approvedPost(SocialAccount $account, array $media = []): SocialPost
    {
        $post = SocialPost::create([
            'user_id' => $this->owner->tenantId(),
            'created_by' => $this->owner->id,
            'title' => 'عرض الشتاء',
            'body' => 'خصم 20% على أول طلب.',
            'media' => $media,
            'status' => SocialPost::STATUS_DRAFT,
            'ai_mode' => SocialPost::AI_SUGGEST,
        ]);

        SocialPostTarget::create([
            'post_id' => $post->id, 'social_account_id' => $account->id,
            'provider' => 'meta', 'status' => SocialPostTarget::STATUS_PENDING,
        ]);

        return app(SocialPublishingService::class)->approve($post, $this->owner);
    }

    public function test_a_facebook_page_post_goes_out_with_one_call(): void
    {
        config(['social.allow_unverified_connectors' => true]);
        Http::fake(['graph.facebook.com/*' => Http::response(['id' => 'page_123_456'], 200)]);

        $post = $this->approvedPost($this->account(SocialAccount::ACCOUNT_FACEBOOK_PAGE));
        $result = app(SocialPublishingService::class)->publish($post, $this->owner);

        $this->assertSame(SocialPost::STATUS_PUBLISHED, $result->status);
        Http::assertSent(fn ($r) => $r->url() === 'https://graph.facebook.com/v21.0/page-555/feed'
            && $r['message'] === 'خصم 20% على أول طلب.');
        Http::assertSentCount(1);
        $this->assertSame('https://www.facebook.com/page_123_456', $result->targets->first()->url);
    }

    public function test_instagram_publishes_through_a_media_container(): void
    {
        config(['social.allow_unverified_connectors' => true]);
        Http::fake([
            'graph.facebook.com/v21.0/ig-555/media' => Http::response(['id' => 'container-1'], 200),
            'graph.facebook.com/v21.0/ig-555/media_publish' => Http::response(['id' => 'ig_media_9'], 200),
        ]);

        $post = $this->approvedPost($this->account(SocialAccount::ACCOUNT_INSTAGRAM), [
            ['path' => 'social/1/1/cover.jpg', 'url' => 'https://cdn.example.test/cover.jpg', 'alt' => 'غلاف'],
        ]);
        $result = app(SocialPublishingService::class)->publish($post, $this->owner);

        $this->assertSame(SocialPost::STATUS_PUBLISHED, $result->status);
        Http::assertSent(fn ($r) => $r->url() === 'https://graph.facebook.com/v21.0/ig-555/media'
            && $r['image_url'] === 'https://cdn.example.test/cover.jpg'
            && $r['caption'] === 'خصم 20% على أول طلب.');
        Http::assertSent(fn ($r) => $r->url() === 'https://graph.facebook.com/v21.0/ig-555/media_publish'
            && $r['creation_id'] === 'container-1');
        Http::assertSentCount(2);

        $target = $result->targets->first();
        $this->assertSame('ig_media_9', $target->provider_post_id);
        // Instagram's permalink cannot be built from the media id, so none is invented.
        $this->assertNull($target->url);
    }

    public function test_instagram_without_an_image_is_refused_before_any_request(): void
    {
        config(['social.allow_unverified_connectors' => true]);
        Http::fake();

        $post = $this->approvedPost($this->account(SocialAccount::ACCOUNT_INSTAGRAM));
        $result = app(SocialPublishingService::class)->publish($post, $this->owner);

        $this->assertSame(SocialPost::STATUS_FAILED, $result->status);
        $this->assertSame(SocialPostTarget::STATUS_FAILED, $result->targets->first()->status);
        $this->assertStringContainsString('needs at least one image', (string) $result->targets->first()->error);
        Http::assertNothingSent();
    }

    public function test_a_missing_container_stops_the_publish(): void
    {
        config(['social.allow_unverified_connectors' => true]);
        Http::fake([
            'graph.facebook.com/v21.0/ig-555/media' => Http::response(['id' => ''], 200),
        ]);

        $post = $this->approvedPost($this->account(SocialAccount::ACCOUNT_INSTAGRAM), [
            ['path' => 'social/1/1/cover.jpg', 'url' => 'https://cdn.example.test/cover.jpg'],
        ]);
        $result = app(SocialPublishingService::class)->publish($post, $this->owner);

        $this->assertSame(SocialPost::STATUS_FAILED, $result->status);
        Http::assertSentCount(1);
        Http::assertNotSent(fn ($r) => str_contains($r->url(), 'media_publish'));
    }

    public function test_by_default_the_adapter_refuses_before_calling_the_graph_api(): void
    {
        config(['social.allow_unverified_connectors' => false]);
        Http::fake();

        $post = $this->approvedPost($this->account(SocialAccount::ACCOUNT_FACEBOOK_PAGE));
        $result = app(SocialPublishingService::class)->publish($post, $this->owner);

        $this->assertSame(SocialPost::STATUS_FAILED, $result->status);
        $this->assertStringContainsString('not been verified', (string) $result->targets->first()->error);
        Http::assertNothingSent();
    }
}
