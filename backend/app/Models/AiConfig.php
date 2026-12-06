<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiConfig extends Model
{
    use HasFactory;

    /** The owner's platform model: pays for platform AI, never touches a customer's credits. */
    public const SCOPE_PLATFORM = 'platform';

    /** A customer's own model: its calls are debited from that customer's plan credits. */
    public const SCOPE_CUSTOMER = 'customer';

    /**
     * A row created without an explicit scope is a customer's own configuration. The database
     * default stays "platform" so rows that existed before the split kept their meaning, and the
     * platform scope is always written explicitly by the owner's AI Center endpoints.
     */
    protected $attributes = ['scope' => self::SCOPE_CUSTOMER];

    protected $fillable = [
        'user_id',
        'scope',
        'provider',
        'api_key',
        'model',
        'is_active',
        'monthly_token_limit',
        'current_month_tokens',
        'metadata',
    ];

    protected $casts = [
        'api_key' => 'encrypted',
        'is_active' => 'boolean',
        'monthly_token_limit' => 'integer',
        'current_month_tokens' => 'integer',
        'metadata' => 'array',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function toSafeArray(): array
    {
        $maskedKey = null;
        if (!empty($this->api_key)) {
            $len = strlen($this->api_key);
            $suffix = substr($this->api_key, -4);
            $maskedKey = '••••••••' . $suffix;
        }

        return [
            'id' => $this->id,
            'scope' => $this->scope,
            'provider' => $this->provider,
            'model' => $this->model,
            'is_active' => $this->is_active,
            'is_configured' => !empty($this->api_key),
            'api_key_masked' => $maskedKey,
            'monthly_token_limit' => $this->monthly_token_limit,
            'current_month_tokens' => $this->current_month_tokens,
            'base_url' => $this->metadata['base_url'] ?? null,
            'metadata' => $this->metadata,
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
