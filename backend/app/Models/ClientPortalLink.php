<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ClientPortalLink extends Model
{
    protected $fillable = ['client_id', 'token_hash', 'expires_at', 'revoked_at', 'last_used_at'];

    protected $casts = ['expires_at' => 'datetime', 'revoked_at' => 'datetime', 'last_used_at' => 'datetime'];

    public function client()
    {
        return $this->belongsTo(Client::class);
    }

    public static function hash(string $token): string
    {
        return hash('sha256', $token);
    }
}
