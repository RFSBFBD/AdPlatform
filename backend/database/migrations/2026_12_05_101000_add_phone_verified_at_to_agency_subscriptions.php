<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** The number was checked as a real number for its country when the account was created. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('agency_subscriptions', function (Blueprint $table) {
            if (! Schema::hasColumn('agency_subscriptions', 'phone_verified_at')) {
                $table->timestamp('phone_verified_at')->nullable()->after('whatsapp');
            }
        });
    }

    public function down(): void
    {
        Schema::table('agency_subscriptions', function (Blueprint $table) {
            if (Schema::hasColumn('agency_subscriptions', 'phone_verified_at')) {
                $table->dropColumn('phone_verified_at');
            }
        });
    }
};
