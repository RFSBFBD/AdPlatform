<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * One row per verification code sent to an email address. The code itself is
 * never stored, only its hash. The account code always goes to email; there is
 * no WhatsApp code.
 */
class VerificationCode extends Model
{
    protected $table = 'verification_codes';

    public const CHANNEL_EMAIL = 'email';

    public const STATUS_PENDING = 'pending';
    public const STATUS_SENT = 'sent';
    public const STATUS_TEST = 'test';
    public const STATUS_FAILED = 'failed';

    protected $fillable = [
        'channel', 'destination', 'purpose', 'code_hash', 'max_attempts',
        'expires_at', 'delivery_status', 'ip',
    ];

    protected function casts(): array
    {
        return [
            'expires_at' => 'datetime',
            'verified_at' => 'datetime',
            'token_expires_at' => 'datetime',
            'consumed_at' => 'datetime',
        ];
    }
}
