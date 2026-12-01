<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Additive only. First-party, pseudonymous: random visitor id, no IP, no user agent. Deleted after the retention period.
return new class extends Migration {
    public function up(): void
    {
        Schema::create('site_events', function (Blueprint $table) {
            $table->id();
            $table->string('visitor_id', 40)->index();
            $table->string('event', 16);          // page_view | scroll | click
            $table->string('page', 32);           // e.g. welcome
            $table->string('target', 32)->nullable(); // clicked element key
            $table->unsignedSmallInteger('depth')->nullable(); // 25/50/75/100
            $table->string('lang', 2)->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('site_events');
    }
};
