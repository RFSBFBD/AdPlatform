<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AiCreditEntry extends Model
{
    protected $table = 'ai_credit_ledger';
    public $timestamps = false;
    protected $fillable = ['user_id', 'period', 'kind', 'delta', 'action', 'note', 'actor_id', 'metadata'];

    protected function casts(): array
    {
        return ['delta' => 'integer', 'metadata' => 'array', 'created_at' => 'datetime'];
    }
}
