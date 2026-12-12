<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Who answers a comment is the owner's call per comment: himself, or the AI with him watching. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('social_comments', function (Blueprint $t) {
            $t->string('answer_by', 12)->nullable()->after('status');
        });
    }

    public function down(): void
    {
        Schema::table('social_comments', function (Blueprint $t) {
            $t->dropColumn('answer_by');
        });
    }
};
