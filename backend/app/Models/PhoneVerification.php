<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PhoneVerification extends Model
{
    public const CHANNEL_WHATSAPP = 'whatsapp';
    public const CHANNEL_EMAIL = 'email';

    public const STATUS_PENDING = 'pending';
    public const STATUS_SENT = 'sent';
    public const STATUS_TEST = 'test';
    public const STATUS_MANUAL = 'manual';
    public const STATUS_FAILED = 'failed';

    protected $fillable = [
        'channel',
        'destination',
        'purpose',
        'code_hash',
        'attempts',
        'max_attempts',
        'expires_at',
        'verified_at',
        'token_hash',
        'token_expires_at',
        'consumed_at',
        'provider',
        'provider_ref',
        'delivery_status',
        'ip',
    ];

    protected function casts(): array
    {
        return [
            'expires_at' => 'datetime',
            'verified_at' => 'datetime',
            'token_expires_at' => 'datetime',
            'consumed_at' => 'datetime',
            'attempts' => 'integer',
            'max_attempts' => 'integer',
        ];
    }
}
