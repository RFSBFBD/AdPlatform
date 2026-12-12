<?php

namespace Tests\Feature;

use App\Models\SocialAccount;
use App\Models\SocialComment;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * The real send to Meta. The switch that allows it is off by default, so these tests turn it on
 * deliberately and the adapter is exercised against a faked Graph API, never a live Page.
 */
class SocialCommentSendTest extends TestCase
{
    use DatabaseTransactions;

    private User $owner;
    private SocialAccount $account;
    private SocialComment $comment;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder)->run();
        $this->owner = User::factory()->create();
        $this->owner->assignRole('Owner');

        $this->account = SocialAccount::create([
            'user_id' => $this->owner->tenantId(), 'provider' => 'meta', 'provider_account_id' => 'page-'.uniqid(),
            'name' => 'صفحة قرارات', 'access_token' => 'page-token', 'status' => SocialAccount::STATUS_CONNECTED,
        ]);

        $this->comment = SocialComment::create([
            'user_id' => $this->owner->tenantId(), 'social_account_id' => $this->account->id, 'provider' => 'meta',
            'provider_comment_id' => 'c-123', 'author_name' => 'سارة', 'body' => 'السعر كام؟',
            'status' => SocialComment::STATUS_RECEIVED, 'reply_body' => 'كلمينا على الخاص ونبعتلك التفاصيل.',
        ]);
    }

    public function test_with_sending_off_the_reply_stays_a_draft(): void
    {
        config(['social.allow_sending_replies' => false]);
        Http::fake();

        $this->actingAs($this->owner, 'sanctum')
            ->postJson("/api/v1/social/comments/{$this->comment->id}/send")
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'sending_disabled');

        Http::assertNothingSent();
        $fresh = $this->comment->fresh();
        $this->assertSame(SocialComment::STATUS_RECEIVED, $fresh->status);
        $this->assertNull($fresh->replied_at);
    }

    public function test_with_sending_on_the_reply_goes_out_and_is_recorded(): void
    {
        config(['social.allow_sending_replies' => true, 'social.allow_unverified_connectors' => true]);
        Http::fake(['graph.facebook.com/*' => Http::response(['id' => 'reply-999'], 200)]);

        $this->actingAs($this->owner, 'sanctum')
            ->postJson("/api/v1/social/comments/{$this->comment->id}/send")
            ->assertOk()
            ->assertJsonPath('data.sent', true)
            ->assertJsonPath('data.provider_comment_id', 'reply-999')
            ->assertJsonPath('data.url', 'https://www.facebook.com/reply-999');

        Http::assertSent(function ($request) {
            return $request->url() === 'https://graph.facebook.com/v21.0/c-123/comments'
                && $request['message'] === 'كلمينا على الخاص ونبعتلك التفاصيل.';
        });

        $fresh = $this->comment->fresh();
        $this->assertSame(SocialComment::STATUS_ANSWERED, $fresh->status);
        $this->assertNotNull($fresh->replied_at);
        $this->assertSame('reply-999', $fresh->meta['provider_reply_id']);
    }

    public function test_an_unverified_adapter_does_not_reach_the_api(): void
    {
        config(['social.allow_sending_replies' => true, 'social.allow_unverified_connectors' => false]);
        Http::fake();

        $this->actingAs($this->owner, 'sanctum')
            ->postJson("/api/v1/social/comments/{$this->comment->id}/send")
            ->assertStatus(502)
            ->assertJsonPath('error.code', 'provider_refused');

        Http::assertNothingSent();
    }

    public function test_a_provider_refusal_leaves_the_comment_unanswered(): void
    {
        config(['social.allow_sending_replies' => true, 'social.allow_unverified_connectors' => true]);
        Http::fake(['graph.facebook.com/*' => Http::response(['error' => ['message' => 'nope']], 400)]);

        $this->actingAs($this->owner, 'sanctum')
            ->postJson("/api/v1/social/comments/{$this->comment->id}/send")
            ->assertStatus(502)
            ->assertJsonPath('error.code', 'provider_refused');

        $fresh = $this->comment->fresh();
        $this->assertSame(SocialComment::STATUS_RECEIVED, $fresh->status);
        $this->assertNull($fresh->replied_at);
    }

    public function test_nothing_is_sent_when_there_is_no_reply_text(): void
    {
        config(['social.allow_sending_replies' => true, 'social.allow_unverified_connectors' => true]);
        Http::fake();
        $this->comment->update(['reply_body' => null]);

        $this->actingAs($this->owner, 'sanctum')
            ->postJson("/api/v1/social/comments/{$this->comment->id}/send")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'no_reply_text');

        Http::assertNothingSent();
    }

    public function test_another_workspaces_comment_cannot_be_sent(): void
    {
        config(['social.allow_sending_replies' => true, 'social.allow_unverified_connectors' => true]);
        Http::fake();

        $stranger = User::factory()->create();
        $theirAccount = SocialAccount::create([
            'user_id' => $stranger->tenantId(), 'provider' => 'meta', 'provider_account_id' => 'page-theirs',
            'name' => 'صفحة', 'access_token' => 't', 'status' => SocialAccount::STATUS_CONNECTED,
        ]);
        $theirs = SocialComment::create([
            'user_id' => $stranger->tenantId(), 'social_account_id' => $theirAccount->id, 'provider' => 'meta',
            'provider_comment_id' => 'x-1', 'body' => 'مش بتاعي', 'status' => SocialComment::STATUS_RECEIVED,
            'reply_body' => 'رد',
        ]);

        $this->actingAs($this->owner, 'sanctum')
            ->postJson("/api/v1/social/comments/{$theirs->id}/send")
            ->assertStatus(404);

        Http::assertNothingSent();
    }
}
