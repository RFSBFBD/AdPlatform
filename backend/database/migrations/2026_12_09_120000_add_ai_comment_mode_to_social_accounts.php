<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Organic accounts only: who answers the comments. The default is off, and the agency owner is the
 * one who grants the AI either the right to suggest or the right to answer on its own.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('social_accounts', function (Blueprint $t) {
            $t->string('ai_comment_mode', 16)->default('off')->after('status');
        });
    }

    public function down(): void
    {
        Schema::table('social_accounts', function (Blueprint $t) {
            $t->dropColumn('ai_comment_mode');
        });
    }
};
