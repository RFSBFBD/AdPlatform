<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Phase 3: one budget rule per client and the alerts it raises. Additive: three new tables only (alert_rules, alerts, report_schedules). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('alert_rules', function (Blueprint $t) {
            $t->id();
            $t->foreignId('client_id')->unique()->constrained('clients')->cascadeOnDelete();
            $t->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $t->decimal('monthly_cap', 14, 2);
            $t->char('currency', 3);
            $t->unsignedSmallInteger('warn_percent')->default(80);
            $t->boolean('active')->default(true);
            $t->timestamps();
        });

        Schema::create('alerts', function (Blueprint $t) {
            $t->id();
            $t->foreignId('client_id')->constrained('clients')->cascadeOnDelete();
            $t->foreignId('alert_rule_id')->constrained('alert_rules')->cascadeOnDelete();
            $t->string('kind', 10); // warn | cap
            $t->char('period', 7);  // YYYY-MM
            $t->decimal('spend', 14, 2);
            $t->decimal('cap', 14, 2);
            $t->char('currency', 3);
            $t->timestamp('read_at')->nullable();
            $t->timestamp('created_at')->useCurrent();
            $t->unique(['alert_rule_id', 'kind', 'period']);
            $t->index(['client_id', 'read_at']);
        });

        // One schedule per client: when due, a "report ready" notice appears in the app (ready_at > seen_at).
        Schema::create('report_schedules', function (Blueprint $t) {
            $t->id();
            $t->foreignId('client_id')->unique()->constrained('clients')->cascadeOnDelete();
            $t->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $t->string('frequency', 10); // weekly | monthly
            $t->unsignedSmallInteger('days'); // report window: 7 | 30 | 90
            $t->boolean('active')->default(true);
            $t->timestamp('next_run_at');
            $t->timestamp('ready_at')->nullable();
            $t->timestamp('seen_at')->nullable();
            $t->timestamps();
            $t->index(['active', 'next_run_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('report_schedules');
        Schema::dropIfExists('alerts');
        Schema::dropIfExists('alert_rules');
    }
};
