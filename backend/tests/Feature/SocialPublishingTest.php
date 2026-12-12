<?php

namespace Tests\Feature;

use App\Models\SocialAccount;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

/**
 * The publishing path end to end, with a connector that talks to nothing.
 * What is asserted here is the promise, not the HTTP: nothing goes out without a person's
 * approval unless autopublish was switched on, every target records its own outcome, and a
 * connector that has never been verified refuses instead of guessing.
 */
class SocialPublishingTest extends TestCase
{
    use DatabaseTransactions;

    private function agency(): User
    {
        (new RoleAndPermissionSeeder)->run();
        $user = User::factory()->create();
        $user->assignRole('Agency');

        return $user;
    }

    private function connect(User $user, string $provider = 'meta', string $handle = 'qarrarat'): SocialAccount
    {
        return SocialAccount::create([
            'user_id' => $user->tenantId(),
            'provider' => $provider,
            'provider_account_id' => 'page-'.$provider,
            'name' => 'قرارات',
            'handle' => $handle,
            'access_token' => 'test-token-not-real',
            'status' => SocialAccount::STATUS_CONNECTED,
        ]);
    }

    private function draft(User $user, SocialAccount $account, array $overrides = []): array
    {
        return $this->actingAs($user, 'sanctum')->postJson('/api/v1/social/posts', array_merge([
            'title' => 'منشور تجربة',
            'body' => 'كل أرقام حملاتك في مكان واحد.',
            'accounts' => [$account->id],
        ], $overrides))->assertCreated()->json('data');
    }

    public function test_the_connector_catalogue_lists_every_provider_with_autopublish_off(): void
    {
        $user = $this->agency();

        $response = $this->actingAs($user, 'sanctum')->getJson('/api/v1/social/connectors')->assertOk();

        $this->assertCount(5, $response->json('data.providers'));
        $this->assertFalse($response->json('data.autopublish_enabled'));
        $this->assertFalse($response->json('data.connectors_verified'));
        $this->assertSame(['meta', 'tiktok', 'snapchat', 'x', 'linkedin'], array_column($response->json('data.providers'), 'key'));
    }

    public function test_a_connected_account_never_returns_its_token(): void
    {
        $user = $this->agency();
        $this->connect($user);

        $response = $this->actingAs($user, 'sanctum')->getJson('/api/v1/social/accounts')->assertOk();

        $this->assertCount(1, $response->json('data.accounts'));
        $this->assertArrayNotHasKey('access_token', $response->json('data.accounts.0'));
        $this->assertStringNotContainsString('test-token-not-real', $response->getContent());
    }

    public function test_publishing_without_approval_is_refused_by_default(): void
    {
        config(['social.providers.meta.driver' => 'fake']);
        $user = $this->agency();
        $account = $this->connect($user);
        $post = $this->draft($user, $account);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/social/posts/'.$post['id'].'/publish')
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'approval_required');

        $this->assertDatabaseHas('social_posts', ['id' => $post['id'], 'status' => 'draft']);
        $this->assertDatabaseMissing('social_post_targets', ['post_id' => $post['id'], 'status' => 'published']);
    }

    public function test_an_approved_post_publishes_and_records_every_step(): void
    {
        config(['social.providers.meta.driver' => 'fake']);
        $user = $this->agency();
        $account = $this->connect($user);
        $post = $this->draft($user, $account);

        $this->actingAs($user, 'sanctum')->postJson('/api/v1/social/posts/'.$post['id'].'/approve')->assertOk();

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/social/posts/'.$post['id'].'/publish')
            ->assertOk()
            ->assertJsonPath('data.status', 'published');

        $this->assertSame('fake-meta-'.$post['id'], $response->json('data.targets.0.provider_post_id'));
        $this->assertDatabaseHas('social_post_targets', [
            'post_id' => $post['id'],
            'status' => 'published',
            'provider_post_id' => 'fake-meta-'.$post['id'],
        ]);
        $this->assertDatabaseHas('social_publish_events', ['post_id' => $post['id'], 'event' => 'approved']);
        $this->assertDatabaseHas('social_publish_events', ['post_id' => $post['id'], 'event' => 'publish_started']);
        $this->assertDatabaseHas('social_publish_events', ['post_id' => $post['id'], 'event' => 'target_published']);
        $this->assertDatabaseHas('social_publish_events', ['post_id' => $post['id'], 'event' => 'publish_finished']);
    }

    public function test_a_provider_refusal_lands_on_the_target_and_marks_the_post_failed(): void
    {
        config(['social.providers.meta.driver' => 'fake']);
        $user = $this->agency();
        $account = $this->connect($user, 'meta', 'fail');
        $post = $this->draft($user, $account);

        $this->actingAs($user, 'sanctum')->postJson('/api/v1/social/posts/'.$post['id'].'/approve')->assertOk();

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/social/posts/'.$post['id'].'/publish')
            ->assertOk()
            ->assertJsonPath('data.status', 'failed');

        $this->assertSame('failed', $response->json('data.targets.0.status'));
        $this->assertStringContainsString('refused the post', (string) $response->json('data.targets.0.error'));
        $this->assertDatabaseHas('social_publish_events', ['post_id' => $post['id'], 'event' => 'target_failed']);
    }

    public function test_an_unverified_connector_refuses_instead_of_calling_the_provider(): void
    {
        $user = $this->agency();
        $account = $this->connect($user);
        $post = $this->draft($user, $account);

        $this->actingAs($user, 'sanctum')->postJson('/api/v1/social/posts/'.$post['id'].'/approve')->assertOk();

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/social/posts/'.$post['id'].'/publish')
            ->assertOk()
            ->assertJsonPath('data.status', 'failed');

        $this->assertStringContainsString('has not been verified', (string) $response->json('data.targets.0.error'));
        $this->assertDatabaseHas('social_publish_events', ['post_id' => $post['id'], 'event' => 'target_failed']);
    }

    public function test_autopublish_is_refused_while_the_deployment_switch_is_off(): void
    {
        config(['social.providers.meta.driver' => 'fake', 'social.allow_autopublish' => false]);
        $user = $this->agency();
        $account = $this->connect($user);
        $post = $this->draft($user, $account, ['ai_mode' => 'autopublish']);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/social/posts/'.$post['id'].'/publish')
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'autopublish_disabled');
    }

    public function test_a_viewer_cannot_write_but_can_read_the_catalogue(): void
    {
        $user = $this->agency();
        $viewer = User::factory()->create();
        $viewer->assignRole('Viewer');

        $this->actingAs($viewer, 'sanctum')->getJson('/api/v1/social/connectors')->assertOk();
        $this->actingAs($viewer, 'sanctum')
            ->postJson('/api/v1/social/posts', ['title' => 'x', 'body' => 'y'])
            ->assertForbidden();
    }

    public function test_a_post_from_another_workspace_is_not_reachable(): void
    {
        config(['social.providers.meta.driver' => 'fake']);
        $owner = $this->agency();
        $account = $this->connect($owner);
        $post = $this->draft($owner, $account);

        $other = User::factory()->create();
        $other->assignRole('Agency');

        $this->actingAs($other, 'sanctum')->getJson('/api/v1/social/posts/'.$post['id'])->assertNotFound();
    }
}
