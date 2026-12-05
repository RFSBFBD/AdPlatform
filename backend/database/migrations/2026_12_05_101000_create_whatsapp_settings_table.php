<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The verification sender, configured by the platform owner inside the admin
 * panel (not from environment variables, so the provider can be switched
 * without a redeploy). Credentials are stored encrypted.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('whatsapp_settings', function (Blueprint $table) {
            $table->id();
            $table->string('provider', 16)->default('none');
            $table->boolean('test_mode')->default(true);
            $table->string('meta_phone_number_id', 64)->nullable();
            $table->string('meta_template_name', 64)->nullable();
            $table->string('meta_template_lang', 16)->nullable();
            $table->text('meta_access_token')->nullable();
            $table->string('twilio_account_sid', 64)->nullable();
            $table->text('twilio_auth_token')->nullable();
            $table->string('twilio_from', 32)->nullable();
            $table->unsignedSmallInteger('code_ttl_minutes')->default(10);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('whatsapp_settings');
    }
};
