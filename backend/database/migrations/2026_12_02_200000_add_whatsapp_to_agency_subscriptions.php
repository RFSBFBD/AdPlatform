<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Additive only: one nullable column for the WhatsApp number a self-signup
// agency asks to be contacted on. No existing rows are touched.
return new class extends Migration {
    public function up(): void
    {
        Schema::table('agency_subscriptions', function (Blueprint $table) {
            $table->string('whatsapp', 32)->nullable()->after('notes');
        });
    }

    public function down(): void
    {
        Schema::table('agency_subscriptions', function (Blueprint $table) {
            $table->dropColumn('whatsapp');
        });
    }
};
