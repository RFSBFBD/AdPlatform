<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * One row per verification code sent to a phone number or an email address.
 * The code itself is never stored: only a hash. A verified row hands out a
 * one-time token that the signup call must present, so a number cannot be
 * "verified" by skipping the code step.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('phone_verifications', function (Blueprint $table) {
            $table->id();
            $table->string('channel', 16)->default('whatsapp');
            $table->string('destination', 190);
            $table->string('purpose', 32)->default('signup');
            $table->string('code_hash', 255)->nullable();
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->unsignedTinyInteger('max_attempts')->default(5);
            $table->timestamp('expires_at');
            $table->timestamp('verified_at')->nullable();
            $table->string('token_hash', 64)->nullable();
            $table->timestamp('token_expires_at')->nullable();
            $table->timestamp('consumed_at')->nullable();
            $table->string('provider', 24)->nullable();
            $table->string('provider_ref', 190)->nullable();
            $table->string('delivery_status', 24)->default('pending');
            $table->string('ip', 45)->nullable();
            $table->timestamps();

            $table->index(['channel', 'destination', 'purpose']);
            $table->index('token_hash');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('phone_verifications');
    }
};
