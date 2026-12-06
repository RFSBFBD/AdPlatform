<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Makes the two AI scopes fully independent.
 *
 * A platform row belongs to the platform, not to a person, so user_id becomes nullable.
 * The old "one row per user and provider" rule is replaced by one rule per scope:
 *   - platform: provider is unique on its own
 *   - customer: user_id + provider stays unique, as before
 *
 * Additive and reversible: no row is rewritten, no column is dropped.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE ai_configs ALTER COLUMN user_id DROP NOT NULL');

        Schema::table('ai_configs', function ($table) {
            $table->dropUnique('ai_configs_user_id_provider_unique');
        });

        DB::statement("CREATE UNIQUE INDEX ai_configs_platform_provider_unique ON ai_configs (provider) WHERE scope = 'platform'");
        DB::statement("CREATE UNIQUE INDEX ai_configs_customer_user_provider_unique ON ai_configs (user_id, provider) WHERE scope = 'customer'");
    }

    public function down(): void
    {
        DB::statement('DROP INDEX IF EXISTS ai_configs_customer_user_provider_unique');
        DB::statement('DROP INDEX IF EXISTS ai_configs_platform_provider_unique');

        Schema::table('ai_configs', function ($table) {
            $table->unique(['user_id', 'provider'], 'ai_configs_user_id_provider_unique');
        });

        DB::statement('ALTER TABLE ai_configs ALTER COLUMN user_id SET NOT NULL');
    }
};
