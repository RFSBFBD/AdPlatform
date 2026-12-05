<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * One row per trial request, granted or refused. Additive only.
 * This ledger is what stops the same company taking a second free trial.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('trial_claims', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('phone_e164', 32)->nullable();
            $table->string('email', 190)->nullable();
            $table->string('email_domain', 190)->nullable();
            $table->string('website_domain', 190)->nullable();
            $table->string('ip', 45)->nullable();
            $table->string('outcome', 16)->default('granted');
            $table->string('reason', 64)->nullable();
            $table->text('reason_detail')->nullable();
            $table->boolean('granted_manually')->default(false);
            $table->timestamps();

            $table->index(['outcome', 'created_at']);
            $table->index('phone_e164');
            $table->index('email');
            $table->index('email_domain');
            $table->index('website_domain');
            $table->index('ip');
        });

        Schema::table('agency_subscriptions', function (Blueprint $table) {
            $table->boolean('trial_used')->default(false)->after('trial_ends_at');
        });
    }

    public function down(): void
    {
        Schema::table('agency_subscriptions', function (Blueprint $table) {
            $table->dropColumn('trial_used');
        });

        Schema::dropIfExists('trial_claims');
    }
};
