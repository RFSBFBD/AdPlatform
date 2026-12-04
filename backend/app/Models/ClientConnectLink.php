<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ClientConnectLink extends Model
{
    protected $fillable = ['client_id', 'created_by', 'token_hash', 'expires_at', 'opened_at', 'used_at', 'revoked_at'];

    protected $casts = ['expires_at' => 'datetime', 'opened_at' => 'datetime', 'used_at' => 'datetime', 'revoked_at' => 'datetime'];

    public static function hash(string $token): string
    {
        return hash('sha256', $token);
    }
}
