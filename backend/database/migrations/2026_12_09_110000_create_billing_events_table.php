<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * One row per payment-provider callback, kept as evidence even when the callback is rejected.
 * Additive: a new table only.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('billing_events', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $t->string('driver', 32);
            $t->string('event_type', 64)->nullable();
            $t->string('reference', 191)->nullable();
            $t->string('status', 32)->nullable();
            $t->boolean('verified')->default(false);
            $t->json('payload')->nullable();
            $t->timestamp('received_at')->nullable();
            $t->timestamps();
            $t->index(['driver', 'reference']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('billing_events');
    }
};
