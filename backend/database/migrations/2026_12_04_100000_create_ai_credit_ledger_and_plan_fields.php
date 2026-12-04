<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Additive only: one new table and three nullable/defaulted columns. No data is rewritten.
return new class extends Migration {
    public function up(): void
    {
        Schema::create('ai_credit_ledger', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('period', 7);            // YYYY-MM, the month the row counts against
            $table->string('kind', 16);             // debit | refund | adjustment
            $table->integer('delta');               // negative = credits spent, positive = credits returned or granted
            $table->string('action', 64)->nullable();
            $table->text('note')->nullable();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->jsonb('metadata')->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['user_id', 'period']);
        });

        Schema::table('agency_subscriptions', function (Blueprint $table) {
            $table->string('billing_interval', 16)->default('monthly');
            $table->unsignedInteger('extra_workspaces')->default(0);
            $table->integer('ai_credits_override')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('agency_subscriptions', function (Blueprint $table) {
            $table->dropColumn(['billing_interval', 'extra_workspaces', 'ai_credits_override']);
        });
        Schema::dropIfExists('ai_credit_ledger');
    }
};
