<?php

namespace Tests\Feature;

use App\Models\SocialAccount;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

/**
 * Who answers comments on an organic account is the owner's decision: off by default, and only
 * off / suggest / auto are accepted. This is the organic path, so it never touches ad accounts.
 */
class SocialAiCommentsTest extends TestCase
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

    public function test_a_new_organic_account_starts_with_the_ai_silent(): void
    {
        $account = $this->account();
        $this->assertSame(SocialAccount::AI_COMMENTS_OFF, $account->ai_comment_mode);

        $this->actingAs($this->owner, 'sanctum')
            ->getJson('/api/v1/social/accounts')
            ->assertOk()
            ->assertJsonPath('data.accounts.0.ai_comment_mode', 'off')
            ->assertJsonPath('data.accounts.0.channel', 'organic');
    }

    public function test_the_owner_can_let_the_ai_answer_and_the_change_is_audited(): void
    {
        $account = $this->account();

        $this->actingAs($this->owner, 'sanctum')
            ->putJson("/api/v1/social/accounts/{$account->id}/ai-comments", ['mode' => 'auto'])
            ->assertOk()
            ->assertJsonPath('data.ai_comment_mode', 'auto');

        $this->assertSame('auto', $account->fresh()->ai_comment_mode);
        $this->assertDatabaseHas('audit_logs', ['action' => 'social.ai_comments_changed', 'entity_id' => (string) $account->id]);
    }

    public function test_an_unknown_mode_is_refused(): void
    {
        $account = $this->account();

        $this->actingAs($this->owner, 'sanctum')
            ->putJson("/api/v1/social/accounts/{$account->id}/ai-comments", ['mode' => 'always'])
            ->assertStatus(422);

        $this->assertSame('off', $account->fresh()->ai_comment_mode);
    }

    public function test_another_tenants_account_answers_like_a_missing_one(): void
    {
        $other = User::factory()->create();
        $other->assignRole('Owner');
        $account = $this->account(['user_id' => $other->tenantId()]);

        $this->actingAs($this->owner, 'sanctum')
            ->putJson("/api/v1/social/accounts/{$account->id}/ai-comments", ['mode' => 'auto'])
            ->assertNotFound();
    }

    public function test_the_token_is_never_in_any_response(): void
    {
        $this->account(['access_token' => 'super-secret-token']);

        $body = $this->actingAs($this->owner, 'sanctum')->getJson('/api/v1/social/accounts')->getContent();

        $this->assertStringNotContainsString('super-secret-token', $body);
    }
}
