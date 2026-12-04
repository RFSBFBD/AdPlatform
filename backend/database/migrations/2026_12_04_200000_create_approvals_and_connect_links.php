<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Phase 2: client approvals (two steps, fully logged) and one-time client connect links. Additive: three new tables only. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('approval_requests', function (Blueprint $t) {
            $t->id();
            $t->foreignId('client_id')->constrained('clients')->cascadeOnDelete();
            $t->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $t->string('title', 200);
            $t->text('body')->nullable();
            // draft -> pending_internal -> pending_client -> approved ; changes_requested returns it to draft
            $t->string('status', 30)->default('draft');
            $t->text('last_note')->nullable();
            $t->timestamp('decided_at')->nullable();
            $t->timestamps();
            $t->index(['client_id', 'status']);
        });

        Schema::create('approval_events', function (Blueprint $t) {
            $t->id();
            $t->foreignId('approval_request_id')->constrained('approval_requests')->cascadeOnDelete();
            $t->string('actor_type', 10); // user | client
            $t->foreignId('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $t->string('actor_label', 150)->nullable();
            $t->string('action', 30);
            $t->text('note')->nullable();
            $t->timestamp('created_at')->useCurrent();
            $t->index('approval_request_id');
        });

        Schema::create('client_connect_links', function (Blueprint $t) {
            $t->id();
            $t->foreignId('client_id')->constrained('clients')->cascadeOnDelete();
            $t->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $t->char('token_hash', 64)->unique();
            $t->timestamp('expires_at');
            $t->timestamp('opened_at')->nullable();
            $t->timestamp('used_at')->nullable();
            $t->timestamp('revoked_at')->nullable();
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('client_connect_links');
        Schema::dropIfExists('approval_events');
        Schema::dropIfExists('approval_requests');
    }
};
