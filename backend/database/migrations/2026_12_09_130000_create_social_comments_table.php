<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Comments that arrive from a provider webhook on an organic account. One row per provider comment,
 * unique per account so a retried webhook cannot create a second copy.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('social_comments', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $t->foreignId('social_account_id')->constrained('social_accounts')->cascadeOnDelete();
            $t->string('provider', 32);
            $t->string('provider_comment_id', 191);
            $t->string('parent_provider_comment_id', 191)->nullable();
            $t->string('author_name', 191)->nullable();
            $t->string('author_handle', 191)->nullable();
            $t->text('body')->nullable();
            $t->timestamp('posted_at')->nullable();
            $t->string('status', 24)->default('received');
            $t->text('reply_body')->nullable();
            $t->timestamp('replied_at')->nullable();
            $t->json('meta')->nullable();
            $t->timestamps();
            $t->unique(['social_account_id', 'provider_comment_id']);
            $t->index(['user_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('social_comments');
    }
};
