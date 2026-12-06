<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Splits AI configs by scope: "customer" rows belong to a customer's own plan
 * credits, "platform" rows belong to the owner's platform assistant and never
 * touch a customer's credits.
 *
 * Additive only: one new column plus one index. Existing rows default to
 * "platform" because every row that existed before this split was the owner's
 * platform configuration.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ai_configs', function (Blueprint $table) {
            $table->string('scope', 20)->default('platform')->after('user_id');
            $table->index(['scope', 'is_active']);
        });
    }

    public function down(): void
    {
        Schema::table('ai_configs', function (Blueprint $table) {
            $table->dropIndex(['scope', 'is_active']);
            $table->dropColumn('scope');
        });
    }
};
