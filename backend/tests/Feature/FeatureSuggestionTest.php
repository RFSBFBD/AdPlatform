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

        $response->assertOk();
        $this->assertDatabaseCount('admin_inbox_items', 0);
    }

    public function test_inbox_requires_platform_admin(): void
    {
        $this->getJson('/api/v1/platform/inbox')->assertUnauthorized();

        $user = User::factory()->create(['status' => 'active']);
        $this->actingAs($user, 'sanctum');
        // Not 403: a client account gets the same answer as a route that does not
        // exist, so the admin surface cannot be discovered from outside.
        $this->getJson('/api/v1/platform/inbox')->assertNotFound();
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

    public function test_password_reset_flags_the_admin_inbox_only_for_an_active_account(): void
    {
        \Illuminate\Support\Facades\Notification::fake();
        $pending = User::factory()->create(['email' => 'pending-flag@example.com', 'status' => 'pending']);
        $active = User::factory()->create(['email' => 'active-flag@example.com', 'status' => 'active']);

        $this->postJson('/api/v1/auth/forgot-password', ['email' => $pending->email])->assertOk();
        $this->postJson('/api/v1/auth/forgot-password', ['email' => $active->email])->assertOk();

        // A pending account is still in the sign-up conversation with its owner, so a
        // reset request there is not something the platform owner has to chase.
        $this->assertDatabaseMissing('admin_inbox_items', ['email' => 'pending-flag@example.com']);
        $this->assertDatabaseHas('admin_inbox_items', [
            'type' => 'password_reset_request',
            'email' => 'active-flag@example.com',
            'user_id' => $active->id,
        ]);
    }
}
