<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * One social account a tenant has connected. The provider token is encrypted at rest; nothing
 * in this model ever returns it in an API payload (see SocialController::presentAccount).
 */
class SocialAccount extends Model
{
    use HasFactory;

    public const STATUS_CONNECTED = 'connected';
    public const STATUS_EXPIRED = 'expired';
    public const STATUS_REVOKED = 'revoked';

    protected $fillable = [
        'user_id', 'provider', 'provider_account_id', 'name', 'handle',
        'access_token', 'refresh_token', 'token_expires_at', 'capabilities', 'status',
    ];

    protected $hidden = ['access_token', 'refresh_token'];

    protected $casts = [
        'access_token' => 'encrypted',
        'refresh_token' => 'encrypted',
        'token_expires_at' => 'datetime',
        'capabilities' => 'array',
    ];

    public function targets(): HasMany
    {
        return $this->hasMany(SocialPostTarget::class);
    }
}
