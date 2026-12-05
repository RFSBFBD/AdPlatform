<?php

use App\Models\Plan;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * The free trial is public: it shows on the landing page, the /plans page and
 * the sign-up plan picker. Data only, no schema change.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('plans')->where('key', 'trial')->update([
            'is_active' => true,
            'sort_order' => 0,
            'updated_at' => now(),
        ]);

        Plan::flush();
    }

    public function down(): void
    {
        DB::table('plans')->where('key', 'trial')->update(['is_active' => false, 'updated_at' => now()]);
        Plan::flush();
    }
};
