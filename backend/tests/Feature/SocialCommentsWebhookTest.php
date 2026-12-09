<?php

namespace Tests\Feature;

use App\Models\SocialAccount;
use App\Models\SocialComment;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

/** Comments arriving from a provider: refused without a secret, stored once, and read only by their owner. */
class SocialCommentsWebhookTest extends TestCase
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

    private function account(array $overrides = []): SocialAccount
    {
        return SocialAccount::create(array_merge([
            'user_id' => $this->owner->tenantId(),
            'provider' => 'meta',
            'provider_account_id' => 'page-'.uniqid(),
            'name' => 'صفحة',
            'access_token' => 'token-value',
            'status' => SocialAccount::STATUS_CONNECTED,
        ], $overrides));
    }

    public function test_a_provider_without_a_secret_refuses_the_webhook(): void
    {
        config(['social.webhook_secrets.meta' => '']);
        $account = $this->account();

        $this->postJson('/api/v1/social/webhooks/meta', ['account' => $account->provider_account_id, 'id' => 'c-1', 'body' => 'hi'])
            ->assertStatus(503)
            ->assertJsonPath('error.code', 'webhook_not_configured');

        $this->assertSame(0, SocialComment::where('provider_comment_id', 'c-1')->count());
    }

    public function test_a_wrong_secret_is_forbidden(): void
    {
        config(['social.webhook_secrets.meta' => 'the-real-secret']);
        $account = $this->account();

        $this->postJson('/api/v1/social/webhooks/meta', ['account' => $account->provider_account_id, 'id' => 'c-1'], ['X-Social-Secret' => 'guess'])
            ->assertStatus(403);

        $this->assertSame(0, SocialComment::where('provider_comment_id', 'c-1')->count());
    }

    public function test_a_signed_comment_lands_in_the_inbox_once(): void
    {
        config(['social.webhook_secrets.meta' => 'the-real-secret']);
        $account = $this->account();

        $payload = ['account' => $account->provider_account_id, 'id' => 'c-1', 'author' => 'سارة', 'handle' => '@sara', 'body' => 'سعر كام؟'];
        $this->postJson('/api/v1/social/webhooks/meta', $payload, ['X-Social-Secret' => 'the-real-secret'])
            ->assertStatus(201)
            ->assertJsonPath('data.duplicate', false);

        // The provider retries; the inbox must not show the comment twice.
        $this->postJson('/api/v1/social/webhooks/meta', $payload, ['X-Social-Secret' => 'the-real-secret'])
            ->assertStatus(200)
            ->assertJsonPath('data.duplicate', true);

        $comment = SocialComment::where('provider_comment_id', 'c-1')->sole();
        $this->assertSame($account->id, $comment->social_account_id);
        $this->assertSame($this->owner->tenantId(), $comment->user_id);
        $this->assertSame('سارة', $comment->author_name);
        $this->assertSame(SocialComment::STATUS_RECEIVED, $comment->status);
    }

    public function test_an_unknown_account_is_acknowledged_and_dropped(): void
    {
        config(['social.webhook_secrets.meta' => 'the-real-secret']);

        $this->postJson('/api/v1/social/webhooks/meta', ['account' => 'nobody-here', 'id' => 'c-9'], ['X-Social-Secret' => 'the-real-secret'])
            ->assertStatus(202)
            ->assertJsonPath('data.ignored', true);

        $this->assertSame(0, SocialComment::where('provider_comment_id', 'c-9')->count());
    }

    public function test_the_inbox_lists_only_this_workspaces_comments(): void
    {
        $mine = $this->account();

        $stranger = User::factory()->create();
        $theirAccount = SocialAccount::create([
            'user_id' => $stranger->tenantId(),
            'provider' => 'meta',
            'provider_account_id' => 'page-theirs',
            'name' => 'صفحة تانية',
            'access_token' => 'token',
            'status' => SocialAccount::STATUS_CONNECTED,
        ]);
        SocialComment::create([
            'user_id' => $stranger->tenantId(), 'social_account_id' => $theirAccount->id, 'provider' => 'meta',
            'provider_comment_id' => 'x-1', 'body' => 'مش بتاعي', 'status' => SocialComment::STATUS_RECEIVED,
        ]);

        SocialComment::create([
            'user_id' => $this->owner->tenantId(), 'social_account_id' => $mine->id, 'provider' => 'meta',
            'provider_comment_id' => 'c-1', 'body' => 'بتاعي', 'status' => SocialComment::STATUS_RECEIVED,
        ]);

        $res = $this->actingAs($this->owner, 'sanctum')
            ->getJson('/api/v1/social/comments')
            ->assertOk();

        $this->assertSame(['بتاعي'], collect($res->json('data.comments'))->pluck('body')->all());
    }

    public function test_the_owner_chooses_who_answers_each_comment(): void
    {
        $account = $this->account();
        $comment = SocialComment::create([
            'user_id' => $this->owner->tenantId(), 'social_account_id' => $account->id, 'provider' => 'meta',
            'provider_comment_id' => 'c-1', 'body' => 'سؤال', 'status' => SocialComment::STATUS_RECEIVED,
        ]);

        $this->actingAs($this->owner, 'sanctum')
            ->putJson("/api/v1/social/comments/{$comment->id}", ['answer_by' => 'ai'])
            ->assertOk()
            ->assertJsonPath('data.answer_by', 'ai');

        $this->assertSame(SocialComment::ANSWER_BY_AI, $comment->fresh()->answer_by);
    }

    public function test_a_comment_from_another_workspace_cannot_be_decided(): void
    {
        $stranger = User::factory()->create();
        $theirAccount = SocialAccount::create([
            'user_id' => $stranger->tenantId(), 'provider' => 'meta', 'provider_account_id' => 'page-theirs',
            'name' => 'صفحة', 'access_token' => 't', 'status' => SocialAccount::STATUS_CONNECTED,
        ]);
        $theirs = SocialComment::create([
            'user_id' => $stranger->tenantId(), 'social_account_id' => $theirAccount->id, 'provider' => 'meta',
            'provider_comment_id' => 'x-1', 'body' => 'مش بتاعي', 'status' => SocialComment::STATUS_RECEIVED,
        ]);

        $this->actingAs($this->owner, 'sanctum')
            ->putJson("/api/v1/social/comments/{$theirs->id}", ['answer_by' => 'ai'])
            ->assertStatus(404);

        $this->assertNull($theirs->fresh()->answer_by);
    }
}
