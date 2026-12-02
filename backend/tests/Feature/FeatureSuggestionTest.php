<?php

namespace Tests\Feature;

use App\Models\AdminInboxItem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FeatureSuggestionTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_suggestion_is_stored(): void
    {
        $response = $this->postJson('/api/v1/suggestions', [
            'name' => 'Agency Owner',
            'email' => 'owner@example.com',
            'message' => 'Please add a TikTok reporting breakdown by age group.',
        ]);

        $response->assertCreated()->assertJson(['success' => true]);
        $this->assertDatabaseHas('admin_inbox_items', [
            'type' => 'feature_suggestion',
            'email' => 'owner@example.com',
            'status' => 'new',
        ]);
    }

    public function test_suggestion_requires_a_real_message(): void
    {
        $this->postJson('/api/v1/suggestions', ['message' => 'hi'])->assertStatus(422);
        $this->postJson('/api/v1/suggestions', [])->assertStatus(422);
    }

    public function test_honeypot_submission_is_accepted_but_not_stored(): void
    {
        $response = $this->postJson('/api/v1/suggestions', [
            'message' => 'spam spam spam spam spam',
            'website' => 'http://spam.example',
        ]);

        $response->assertCreated();
        $this->assertDatabaseCount('admin_inbox_items', 0);
    }

    public function test_inbox_requires_platform_admin(): void
    {
        $this->getJson('/api/v1/platform/inbox')->assertUnauthorized();

        $user = User::factory()->create(['status' => 'active']);
        $this->actingAs($user, 'sanctum');
        $this->getJson('/api/v1/platform/inbox')->assertForbidden();
    }

    public function test_platform_admin_reads_and_marks_items(): void
    {
        config(['platform.admin_emails' => ['boss-inbox@example.com']]);
        $admin = User::factory()->create(['status' => 'active', 'email' => 'boss-inbox@example.com']);
        \Spatie\Permission\Models\Role::findOrCreate('Owner');
        $admin->assignRole('Owner');
        $item = AdminInboxItem::create([
            'type' => 'feature_suggestion',
            'message' => 'A real suggestion here.',
            'status' => 'new',
        ]);

        $this->actingAs($admin, 'sanctum');
        $this->getJson('/api/v1/platform/inbox')->assertOk()->assertJsonPath('new_count', 1);
        $this->patchJson('/api/v1/platform/inbox/' . $item->id, ['status' => 'read'])->assertOk();
        $this->assertDatabaseHas('admin_inbox_items', ['id' => $item->id, 'status' => 'read']);
    }

    public function test_password_reset_for_pending_account_flags_the_admin_inbox(): void
    {
        \Illuminate\Support\Facades\Notification::fake();
        $user = User::factory()->create(['email' => 'pending-flag@example.com', 'status' => 'pending']);

        $this->postJson('/api/v1/auth/forgot-password', ['email' => $user->email])->assertOk();

        $this->assertDatabaseHas('admin_inbox_items', [
            'type' => 'password_reset_request',
            'email' => 'pending-flag@example.com',
            'user_id' => $user->id,
        ]);
    }
}
