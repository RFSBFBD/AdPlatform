<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

/**
 * A subscription plan the owner edits from the admin panel. Limits live here;
 * config('platform.plans') stays as the fallback for anything a row leaves blank.
 */
class Plan extends Model
{
    public const TRIAL_KEY = 'trial';
    public const CACHE_KEY = 'platform.plans.catalog';
    public const CACHE_SECONDS = 60;

    protected $fillable = [
        'key',
        'label_ar',
        'label_en',
        'price_egp',
        'workspaces',
        'seats',
        'platforms',
        'ai_credits',
        'max_ad_accounts',
        'features_ar',
        'features_en',
        'is_featured',
        'is_active',
        'hide_powered_by',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'features_ar' => 'array',
            'features_en' => 'array',
            'is_featured' => 'boolean',
            'is_active' => 'boolean',
            'hide_powered_by' => 'boolean',
            'price_egp' => 'float',
            'workspaces' => 'integer',
            'seats' => 'integer',
            'platforms' => 'integer',
            'ai_credits' => 'integer',
            'max_ad_accounts' => 'integer',
            'sort_order' => 'integer',
        ];
    }

    /** Every plan row, keyed by key, cached briefly so limits are not re-read on every request. */
    public static function catalog(): array
    {
        return Cache::remember(self::CACHE_KEY, self::CACHE_SECONDS, function () {
            $out = [];
            foreach (self::query()->orderBy('sort_order')->orderBy('id')->get() as $plan) {
                $out[$plan->key] = $plan->toArray();
            }

            return $out;
        });
    }

    /** @return string[] */
    public static function keys(): array
    {
        $keys = array_keys(self::catalog());
        if ($keys !== []) {
            return $keys;
        }

        return array_keys((array) config('platform.plans', []));
    }

    /** Plans a new signup may choose: active rows only. */
    public static function activeKeys(): array
    {
        $keys = [];
        foreach (self::catalog() as $key => $row) {
            if ($row['is_active'] ?? true) {
                $keys[] = $key;
            }
        }

        return $keys !== [] ? $keys : array_keys((array) config('platform.plans', []));
    }

    /** The limit fields a plan contributes, or null when the key is unknown. */
    public static function limits(string $key): ?array
    {
        $catalog = self::catalog();
        if (! isset($catalog[$key])) {
            return null;
        }
        $row = $catalog[$key];

        return [
            'workspaces' => $row['workspaces'] ?? null,
            'seats' => $row['seats'] ?? null,
            'platforms' => $row['platforms'] ?? null,
            'ai_credits' => $row['ai_credits'] ?? null,
            'max_ad_accounts' => $row['max_ad_accounts'] ?? null,
            'hide_powered_by' => (bool) ($row['hide_powered_by'] ?? false),
        ];
    }

    public static function flush(): void
    {
        Cache::forget(self::CACHE_KEY);
    }
}
