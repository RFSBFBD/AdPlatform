<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Team seats: a member belongs to an agency owner, may be limited to some client workspaces, and joins by invitation. Additive only. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $t) {
            $t->foreignId('agency_owner_id')->nullable()->after('id')->constrained('users')->nullOnDelete();
        });

        Schema::create('client_user', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->foreignId('client_id')->constrained()->cascadeOnDelete();
            $t->unique(['user_id', 'client_id']);
        });

        Schema::create('team_invitations', function (Blueprint $t) {
            $t->id();
            $t->foreignId('agency_owner_id')->constrained('users')->cascadeOnDelete();
            $t->foreignId('invited_by')->nullable()->constrained('users')->nullOnDelete();
            $t->string('email');
            $t->string('name')->nullable();
            $t->string('role');
            $t->json('client_ids')->nullable();
            $t->string('token_hash', 64)->unique();
            $t->timestamp('expires_at');
            $t->timestamp('accepted_at')->nullable();
            $t->timestamp('revoked_at')->nullable();
            $t->timestamps();
            $t->index(['agency_owner_id', 'email']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('team_invitations');
        Schema::dropIfExists('client_user');
        Schema::table('users', fn (Blueprint $t) => $t->dropConstrainedForeignId('agency_owner_id'));
    }
};
