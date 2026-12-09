<?php

namespace Tests\Feature;

use App\Models\SocialPost;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Media on a social post: stored, listed for the reviewer, and never changed under a post that went out. */
class SocialMediaTest extends TestCase
{
    use DatabaseTransactions;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        (new RoleAndPermissionSeeder)->run();
        $this->owner = User::factory()->create();
        $this->owner->assignRole('Owner');
    }

    private function makePost(array $overrides = []): SocialPost
    {
        return SocialPost::create(array_merge([
            'user_id' => $this->owner->tenantId(),
            'created_by' => $this->owner->id,
            'title' => 'منشور',
            'body' => 'نص المنشور',
            'status' => SocialPost::STATUS_DRAFT,
            'ai_mode' => SocialPost::AI_SUGGEST,
        ], $overrides));
    }

    public function test_an_image_is_stored_and_listed_on_the_post(): void
    {
        $post = $this->makePost();

        $this->actingAs($this->owner, 'sanctum')
            ->postJson("/api/v1/social/posts/{$post->id}/media", [
                'file' => UploadedFile::fake()->image('cover.jpg', 800, 600),
                'alt' => 'غلاف',
            ])
            ->assertCreated()
            ->assertJsonPath('data.media.0.mime', 'image/jpeg')
            ->assertJsonPath('data.media.0.width', 800)
            ->assertJsonPath('data.media.0.alt', 'غلاف');

        $media = $post->fresh()->media;
        $this->assertCount(1, $media);
        Storage::disk('public')->assertExists($media[0]['path']);

        $this->actingAs($this->owner, 'sanctum')
            ->getJson("/api/v1/social/posts/{$post->id}")
            ->assertOk()
            ->assertJsonPath('data.media.0.path', $media[0]['path']);
    }

    public function test_a_file_that_is_not_an_image_is_refused(): void
    {
        $post = $this->makePost();

        $this->actingAs($this->owner, 'sanctum')
            ->postJson("/api/v1/social/posts/{$post->id}/media", [
                'file' => UploadedFile::fake()->create('script.pdf', 10, 'application/pdf'),
            ])
            ->assertStatus(422);

        $this->assertNull($post->fresh()->media);
    }

    public function test_an_oversized_image_is_refused(): void
    {
        $post = $this->makePost();

        $this->actingAs($this->owner, 'sanctum')
            ->postJson("/api/v1/social/posts/{$post->id}/media", [
                'file' => UploadedFile::fake()->image('huge.jpg')->size(9000),
            ])
            ->assertStatus(422);
    }

    public function test_another_tenants_post_answers_like_a_missing_one(): void
    {
        $other = User::factory()->create();
        $other->assignRole('Owner');
        $post = SocialPost::create([
            'user_id' => $other->tenantId(),
            'created_by' => $other->id,
            'title' => 'x', 'body' => 'y',
            'status' => SocialPost::STATUS_DRAFT,
            'ai_mode' => SocialPost::AI_SUGGEST,
        ]);

        $this->actingAs($this->owner, 'sanctum')
            ->postJson("/api/v1/social/posts/{$post->id}/media", [
                'file' => UploadedFile::fake()->image('a.jpg'),
            ])
            ->assertNotFound();
    }

    public function test_media_cannot_change_after_the_post_went_out(): void
    {
        $post = $this->makePost(['status' => SocialPost::STATUS_PUBLISHED]);

        $this->actingAs($this->owner, 'sanctum')
            ->postJson("/api/v1/social/posts/{$post->id}/media", [
                'file' => UploadedFile::fake()->image('late.jpg'),
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'post_locked');
    }

    public function test_removing_an_item_deletes_the_file_and_the_entry(): void
    {
        $post = $this->makePost();

        $this->actingAs($this->owner, 'sanctum')
            ->postJson("/api/v1/social/posts/{$post->id}/media", ['file' => UploadedFile::fake()->image('a.jpg')])
            ->assertCreated();

        $path = $post->fresh()->media[0]['path'];

        $this->actingAs($this->owner, 'sanctum')
            ->deleteJson("/api/v1/social/posts/{$post->id}/media/0")
            ->assertOk()
            ->assertJsonPath('data.media', []);

        Storage::disk('public')->assertMissing($path);
    }

    public function test_the_reviewer_sets_the_order_and_the_order_is_kept(): void
    {
        $post = $this->makePost();

        foreach (['a.jpg', 'b.jpg'] as $name) {
            $this->actingAs($this->owner, 'sanctum')
                ->postJson("/api/v1/social/posts/{$post->id}/media", ['file' => UploadedFile::fake()->image($name)])
                ->assertCreated();
        }

        $first = $post->fresh()->media[0]['path'];

        $this->actingAs($this->owner, 'sanctum')
            ->putJson("/api/v1/social/posts/{$post->id}/media/order", ['order' => [1, 0]])
            ->assertOk()
            ->assertJsonPath('data.media.1.path', $first);

        $this->actingAs($this->owner, 'sanctum')
            ->putJson("/api/v1/social/posts/{$post->id}/media/order", ['order' => [0]])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'bad_order');
    }
}
