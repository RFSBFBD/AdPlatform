<?php

namespace Tests\Feature;

use App\Models\SocialAccount;
use App\Models\SocialComment;
use App\Models\User;
use App\Services\Ai\AiManager;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Mockery;
use Tests\TestCase;

/** The AI writes a draft; the owner reviews it; nothing is sent from here. */
class SocialCommentReplyTest extends TestCase
{
    use DatabaseTransactions;

    private User $owner;
    private SocialComment $comment;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder)->run();
        $this->owner = User::factory()->create();
        $this->owner->assignRole('Owner');

        $account = SocialAccount::create([
            'user_id' => $this->owner->tenantId(), 'provider' => 'meta', 'provider_account_id' => 'page-'.uniqid(),
            'name' => 'صفحة قرارات', 'access_token' => 't', 'status' => SocialAccount::STATUS_CONNECTED,
            'ai_comment_mode' => SocialAccount::AI_COMMENTS_AUTO,
        ]);

        $this->comment = SocialComment::create([
            'user_id' => $this->owner->tenantId(), 'social_account_id' => $account->id, 'provider' => 'meta',
            'provider_comment_id' => 'c-1', 'author_name' => 'سارة', 'body' => 'السعر كام؟',
            'status' => SocialComment::STATUS_RECEIVED,
        ]);
    }

    public function test_the_ai_draft_is_stored_and_handed_back_for_review(): void
    {
        $this->mock(AiManager::class, function ($m) {
            $m->shouldReceive('completeJson')->once()->andReturn(['reply' => 'أهلًا سارة، بعتنالك التفاصيل في رسالة.']);
        });

        $this->actingAs($this->owner, 'sanctum')
            ->postJson("/api/v1/social/comments/{$this->comment->id}/draft")
            ->assertOk()
            ->assertJsonPath('data.draft', 'أهلًا سارة، بعتنالك التفاصيل في رسالة.')
            ->assertJsonPath('data.sent', false);

        $this->assertSame('أهلًا سارة، بعتنالك التفاصيل في رسالة.', $this->comment->fresh()->ai_draft);
        // A draft is not a reply that went out.
        $this->assertSame(SocialComment::STATUS_RECEIVED, $this->comment->fresh()->status);
    }

    public function test_without_a_working_ai_key_no_draft_is_invented(): void
    {
        $this->mock(AiManager::class, function ($m) {
            $m->shouldReceive('completeJson')->once()->andReturn(null);
        });

        $this->actingAs($this->owner, 'sanctum')
            ->postJson("/api/v1/social/comments/{$this->comment->id}/draft")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ai_not_configured');

        $this->assertNull($this->comment->fresh()->ai_draft);
    }

    public function test_the_owner_saves_his_own_wording_and_it_is_still_not_sent(): void
    {
        $this->actingAs($this->owner, 'sanctum')
            ->putJson("/api/v1/social/comments/{$this->comment->id}/reply", ['reply_body' => 'تحت أمرك، كلمني على الخاص.'])
            ->assertOk()
            ->assertJsonPath('data.reply_body', 'تحت أمرك، كلمني على الخاص.')
            ->assertJsonPath('data.sent', false);

        $fresh = $this->comment->fresh();
        $this->assertSame('تحت أمرك، كلمني على الخاص.', $fresh->reply_body);
        $this->assertNull($fresh->replied_at);
    }

    public function test_another_workspaces_comment_cannot_be_drafted_on(): void
    {
        $this->mock(AiManager::class, function ($m) {
            $m->shouldNotReceive('completeJson');
        });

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
            ->postJson("/api/v1/social/comments/{$theirs->id}/draft")
            ->assertStatus(404);

        $this->assertNull($theirs->fresh()->ai_draft);
    }

    protected function tearDown(): void
    {
        Mockery::close();
        parent::tearDown();
    }

    public function test_a_workspace_with_no_ai_config_gets_a_refusal_not_a_crash(): void
    {
        $this->mock(AiManager::class, function ($m) {
            $m->shouldReceive('completeJson')->once()->andThrow(new \RuntimeException('No AI provider is configured for this workspace.'));
        });

        $this->actingAs($this->owner, 'sanctum')
            ->postJson("/api/v1/social/comments/{$this->comment->id}/draft")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ai_not_configured');

        $this->assertNull($this->comment->fresh()->ai_draft);
    }
}
