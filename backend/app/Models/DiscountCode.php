<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * A percentage off a signup. Payment happens outside the platform, so the code
 * only has to be honest about what it grants and when it stops working.
 */
class DiscountCode extends Model
{
    protected $fillable = ['code', 'percent', 'is_active', 'expires_at', 'max_uses', 'uses', 'note'];

    protected function casts(): array
    {
        return [
            'percent' => 'integer',
            'is_active' => 'boolean',
            'expires_at' => 'datetime',
            'max_uses' => 'integer',
            'uses' => 'integer',
        ];
    }

    public static function normalize(string $code): string
    {
        return strtoupper(trim($code));
    }

    public static function findUsable(?string $code): ?self
    {
        $normalized = self::normalize((string) $code);
        if ($normalized === '') {
            return null;
        }

        $row = self::where('code', $normalized)->first();
        if (! $row || ! $row->isUsable()) {
            return null;
        }

        return $row;
    }

    public function isUsable(): bool
    {
        if (! $this->is_active) {
            return false;
        }
        if ($this->expires_at !== null && $this->expires_at->isPast()) {
            return false;
        }
        if ($this->max_uses !== null && $this->uses >= $this->max_uses) {
            return false;
        }

        return true;
    }

    /** Why a code cannot be used, for the message the signup sees. */
    public function rejectionReason(): ?string
    {
        if (! $this->is_active) {
            return 'This discount code is switched off.';
        }
        if ($this->expires_at !== null && $this->expires_at->isPast()) {
            return 'This discount code has expired.';
        }
        if ($this->max_uses !== null && $this->uses >= $this->max_uses) {
            return 'This discount code has reached its usage limit.';
        }

        return null;
    }

    /** The price after the discount, rounded to two decimals. */
    public function applyTo(?float $price): ?float
    {
        if ($price === null) {
            return null;
        }

        return round($price * (100 - $this->percent) / 100, 2);
    }
}
