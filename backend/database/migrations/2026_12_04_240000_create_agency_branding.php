<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Phase 4: agency identity shown to its clients. Additive: one new table. Logo is an https image link, no stored files. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('agency_branding', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->unique()->constrained('users')->cascadeOnDelete();
            $t->string('display_name', 80)->nullable();
            $t->string('logo_url', 500)->nullable();
            $t->char('brand_color', 7)->nullable();
            $t->boolean('show_powered_by')->default(true);
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('agency_branding');
    }
};
