<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Discount codes the owner creates for signups: a percentage off, with an expiry and a usage cap. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('discount_codes', function (Blueprint $table) {
            $table->id();
            $table->string('code', 40)->unique();
            $table->unsignedTinyInteger('percent');
            $table->boolean('is_active')->default(true);
            $table->timestamp('expires_at')->nullable();
            $table->unsignedInteger('max_uses')->nullable();
            $table->unsignedInteger('uses')->default(0);
            $table->string('note', 190)->nullable();
            $table->timestamps();
        });

        Schema::table('agency_subscriptions', function (Blueprint $table) {
            if (! Schema::hasColumn('agency_subscriptions', 'discount_code')) {
                $table->string('discount_code', 40)->nullable()->after('billing_interval');
            }
            if (! Schema::hasColumn('agency_subscriptions', 'discount_percent')) {
                $table->unsignedTinyInteger('discount_percent')->nullable()->after('discount_code');
            }
        });
    }

    public function down(): void
    {
        Schema::table('agency_subscriptions', function (Blueprint $table) {
            if (Schema::hasColumn('agency_subscriptions', 'discount_percent')) {
                $table->dropColumn('discount_percent');
            }
            if (Schema::hasColumn('agency_subscriptions', 'discount_code')) {
                $table->dropColumn('discount_code');
            }
        });

        Schema::dropIfExists('discount_codes');
    }
};
