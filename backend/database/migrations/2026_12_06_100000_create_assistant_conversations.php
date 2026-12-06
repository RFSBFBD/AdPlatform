<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Saved conversations for the platform owner's assistant. Additive: two new
 * tables only. Each conversation belongs to one user, and every read is
 * filtered by that owner id, so one owner's chat is never visible to another.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assistant_conversations', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $t->string('title', 120)->nullable();
            $t->timestamps();
            $t->index(['user_id', 'updated_at']);
        });

        Schema::create('assistant_messages', function (Blueprint $t) {
            $t->id();
            $t->foreignId('conversation_id')->constrained('assistant_conversations')->cascadeOnDelete();
            $t->string('role', 12); // user | assistant
            $t->text('content');
            // Which read-only platform tools the answer was built from (names only, no data).
            $t->json('tools')->nullable();
            $t->string('provider', 40)->nullable();
            $t->string('model', 120)->nullable();
            $t->timestamps();
            $t->index(['conversation_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('assistant_messages');
        Schema::dropIfExists('assistant_conversations');
    }
};
