<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A Meta connection is either a Facebook Page or an Instagram business account, and the two publish
 * differently: a Page takes a feed post, Instagram needs an image container and a second publish call.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('social_accounts', function (Blueprint $t) {
            $t->string('account_type', 32)->nullable()->after('provider');
        });
    }

    public function down(): void
    {
        Schema::table('social_accounts', function (Blueprint $t) {
            $t->dropColumn('account_type');
        });
    }
};
