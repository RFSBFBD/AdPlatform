<?php

namespace Tests\Feature;

use App\Models\SocialAccount;
use App\Models\SocialComment;
use App\Models\SocialPost;
use App\Models\SocialPostTarget;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

/** The organic numbers: what was written, what went out, and what came back as comments. */
class SocialAnalyticsTest extends TestCase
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

    private function account(): SocialAccount
    {
        return SocialAccount::create([
            'user_id' => $this->owner->tenantId(),
            'provider' => 'meta',
            'provider_account_id' => 'page-'.uniqid(),
            'name' => 'صفحة',
            'access_token' => 't',
            'status' => SocialAccount::STATUS_CONNECTED,
        ]);
    }

    private function makePost(array $overrides = []): SocialPost
    {
        return SocialPost::create(array_merge([
            'user_id' => $this->owner->tenantId(),
            'created_by' => $this->owner->id,
            'title' => 'منشور',
            'body' => 'نص',
            'status' => SocialPost::STATUS_DRAFT,
            'ai_mode' => SocialPost::AI_SUGGEST,
        ], $overrides));
    }

    public function test_it_counts_the_organic_work_of_this_workspace(): void
    {
        $account = $this->account();
        $published = $this->makePost(['status' => SocialPost::STATUS_PUBLISHED]);
        SocialPostTarget::create(['post_id' => $published->id, 'social_account_id' => $account->id, 'provider' => 'meta', 'status' => 'published']);
        $this->makePost(['status' => SocialPost::STATUS_DRAFT]);

        SocialComment::create([
            'user_id' => $this->owner->tenantId(), 'social_account_id' => $account->id, 'provider' => 'meta',
            'provider_comment_id' => 'c-1', 'body' => 'سؤال', 'status' => SocialComment::STATUS_RECEIVED,
        ]);
        SocialComment::create([
            'user_id' => $this->owner->tenantId(), 'social_account_id' => $account->id, 'provider' => 'meta',
            'provider_comment_id' => 'c-2', 'body' => 'شكرا', 'status' => SocialComment::STATUS_ANSWERED,
        ]);

        $res = $this->actingAs($this->owner, 'sanctum')
            ->getJson('/api/v1/social/analytics?days=30')
            ->assertOk()
            ->assertJsonPath('data.range_days', 30)
            ->assertJsonPath('data.totals.posts', 2)
            ->assertJsonPath('data.totals.published', 1)
            ->assertJsonPath('data.totals.drafts', 1)
            ->assertJsonPath('data.totals.comments', 2)
            ->assertJsonPath('data.totals.comments_open', 1)
            ->assertJsonPath('data.totals.comments_answered', 1)
            ->assertJsonPath('data.totals.accounts', 1)
            ->assertJsonPath('data.by_provider.0.provider', 'meta')
            ->assertJsonPath('data.by_provider.0.posts', 1)
            ->assertJsonPath('data.by_provider.0.comments', 2);

        $this->assertCount(30, $res->json('data.daily'));
    }

    public function test_another_workspaces_work_is_not_counted(): void
    {
        $this->account();

        $stranger = User::factory()->create();
        $theirAccount = SocialAccount::create([
            'user_id' => $stranger->tenantId(), 'provider' => 'meta', 'provider_account_id' => 'page-theirs',
            'name' => 'صفحة', 'access_token' => 't', 'status' => SocialAccount::STATUS_CONNECTED,
        ]);
        SocialPost::create([
            'user_id' => $stranger->tenantId(), 'created_by' => $stranger->id, 'title' => 'منشورهم',
            'body' => 'نص', 'status' => SocialPost::STATUS_PUBLISHED, 'ai_mode' => SocialPost::AI_SUGGEST,
        ]);
        SocialComment::create([
            'user_id' => $stranger->tenantId(), 'social_account_id' => $theirAccount->id, 'provider' => 'meta',
            'provider_comment_id' => 'x-1', 'body' => 'مش بتاعي', 'status' => SocialComment::STATUS_RECEIVED,
        ]);

        $this->actingAs($this->owner, 'sanctum')
            ->getJson('/api/v1/social/analytics')
            ->assertOk()
            ->assertJsonPath('data.totals.posts', 0)
            ->assertJsonPath('data.totals.comments', 0)
            ->assertJsonPath('data.totals.accounts', 1);
    }
}
