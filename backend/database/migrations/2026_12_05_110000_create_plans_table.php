<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Plans move out of config and into the database so the owner can add, edit,
 * reorder and retire them from the admin panel without a deploy. The rows are
 * seeded from the config that was in force, so nothing changes on day one.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('plans', function (Blueprint $table) {
            $table->id();
            $table->string('key', 32)->unique();
            $table->string('label_ar', 80);
            $table->string('label_en', 80);
            $table->decimal('price_egp', 10, 2)->nullable();
            $table->unsignedSmallInteger('workspaces')->nullable();
            $table->unsignedSmallInteger('seats')->nullable();
            $table->unsignedSmallInteger('platforms')->nullable();
            $table->unsignedInteger('ai_credits')->nullable();
            $table->unsignedSmallInteger('max_ad_accounts')->nullable();
            $table->json('features_ar')->nullable();
            $table->json('features_en')->nullable();
            $table->boolean('is_featured')->default(false);
            $table->boolean('is_active')->default(true);
            $table->boolean('hide_powered_by')->default(false);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        $now = now();
        $order = 0;
        foreach ((array) config('platform.plans', []) as $key => $plan) {
            $order += 10;
            DB::table('plans')->insert([
                'key' => $key,
                'label_ar' => (string) ($plan['label'] ?? $key),
                'label_en' => (string) ($plan['label'] ?? $key),
                'price_egp' => $plan['price_egp'] ?? null,
                'workspaces' => $plan['workspaces'] ?? null,
                'seats' => $plan['seats'] ?? null,
                'platforms' => $plan['platforms'] ?? null,
                'ai_credits' => $plan['ai_credits'] ?? null,
                'max_ad_accounts' => $plan['max_ad_accounts'] ?? null,
                'features_ar' => json_encode($this->features($plan, 'ar'), JSON_UNESCAPED_UNICODE),
                'features_en' => json_encode($this->features($plan, 'en'), JSON_UNESCAPED_UNICODE),
                'is_featured' => $key === 'agency',
                'is_active' => $key !== 'trial',
                'hide_powered_by' => (bool) ($plan['hide_powered_by'] ?? false),
                'sort_order' => $order,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    /** Plain lines built from the plan's own limits, so a new plan starts with something true to edit. */
    private function features(array $plan, string $lang): array
    {
        $n = fn ($v) => $v === null ? null : (int) $v;
        $lines = [];
        $ar = [
            'workspaces' => 'مساحات عملاء: {v}',
            'seats' => 'مقاعد فريق: {v}',
            'platforms' => 'منصات إعلانية: {v}',
            'ai_credits' => 'رصيد الذكاء الاصطناعي: {v} شهريًا',
            'max_ad_accounts' => 'حسابات إعلانية: {v}',
        ];
        $en = [
            'workspaces' => 'Client workspaces: {v}',
            'seats' => 'Team seats: {v}',
            'platforms' => 'Ad platforms: {v}',
            'ai_credits' => 'AI credits: {v} per month',
            'max_ad_accounts' => 'Ad accounts: {v}',
        ];
        foreach ($ar as $field => $template) {
            $value = $n($plan[$field] ?? null);
            if ($value === null) {
                continue;
            }
            $lines[] = str_replace('{v}', (string) $value, $lang === 'ar' ? $template : $en[$field]);
        }
        if ($lang === 'ar' && ($plan['hide_powered_by'] ?? false)) {
            $lines[] = 'تقارير العملاء بدون شعار "Powered by Qarrarat"';
        }
        if ($lang === 'en' && ($plan['hide_powered_by'] ?? false)) {
            $lines[] = 'Client reports without the "Powered by Qarrarat" line';
        }

        return $lines;
    }

    public function down(): void
    {
        Schema::dropIfExists('plans');
    }
};
