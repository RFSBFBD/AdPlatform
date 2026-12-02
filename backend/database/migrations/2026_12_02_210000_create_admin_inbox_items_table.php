<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Platform-owner inbox: feature suggestions from the public landing page and
 * password-reset requests from pending/suspended accounts. Additive only.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('admin_inbox_items', function (Blueprint $table) {
            $table->id();
            $table->string('type', 40)->index();
            $table->string('name', 100)->nullable();
            $table->string('email')->nullable();
            $table->text('message');
            $table->string('status', 20)->default('new')->index();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('admin_inbox_items');
    }
};
