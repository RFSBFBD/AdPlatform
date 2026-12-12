<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Organic social publishing: accounts, posts, one row per post x account target, and an event log.
 *
 * Additive only: four new tables, nothing existing is altered. Every row carries the tenant
 * (user_id) of the agency that owns it, so one agency never sees another's accounts or posts.
 * Tokens are stored with the encrypted cast on the model, never in plain text.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('social_accounts', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $t->string('provider', 32);
            $t->string('provider_account_id', 191);
            $t->string('name', 191);
            $t->string('handle', 191)->nullable();
            $t->text('access_token')->nullable();
            $t->text('refresh_token')->nullable();
            $t->timestamp('token_expires_at')->nullable();
            $t->json('capabilities')->nullable();
            $t->string('status', 24)->default('connected');
            $t->timestamps();
            $t->unique(['user_id', 'provider', 'provider_account_id']);
            $t->index(['user_id', 'provider']);
        });

        Schema::create('social_posts', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $t->foreignId('client_id')->nullable()->constrained('clients')->nullOnDelete();
            $t->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $t->string('title', 200);
            $t->text('body');
            $t->json('media')->nullable();
            $t->string('status', 24)->default('draft');
            // suggest = the AI may only propose, a person approves. autopublish is the explicit switch.
            $t->string('ai_mode', 16)->default('suggest');
            $t->json('ai_suggestion')->nullable();
            $t->timestamp('scheduled_at')->nullable();
            $t->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamp('approved_at')->nullable();
            $t->timestamp('published_at')->nullable();
            $t->timestamps();
            $t->index(['user_id', 'status']);
            $t->index(['status', 'scheduled_at']);
        });

        Schema::create('social_post_targets', function (Blueprint $t) {
            $t->id();
            $t->foreignId('post_id')->constrained('social_posts')->cascadeOnDelete();
            $t->foreignId('social_account_id')->constrained('social_accounts')->cascadeOnDelete();
            $t->string('provider', 32);
            $t->string('status', 24)->default('pending');
            $t->string('provider_post_id', 191)->nullable();
            $t->string('url', 500)->nullable();
            $t->text('error')->nullable();
            $t->timestamp('published_at')->nullable();
            $t->json('metrics')->nullable();
            $t->timestamps();
            $t->unique(['post_id', 'social_account_id']);
        });

        Schema::create('social_publish_events', function (Blueprint $t) {
            $t->id();
            $t->foreignId('post_id')->constrained('social_posts')->cascadeOnDelete();
            $t->foreignId('target_id')->nullable()->constrained('social_post_targets')->nullOnDelete();
            $t->string('event', 48);
            $t->json('detail')->nullable();
            $t->string('actor', 191)->nullable();
            $t->timestamps();
            $t->index('post_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('social_publish_events');
        Schema::dropIfExists('social_post_targets');
        Schema::dropIfExists('social_posts');
        Schema::dropIfExists('social_accounts');
    }
};
