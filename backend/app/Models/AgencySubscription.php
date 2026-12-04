<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AgencySubscription extends Model
{
    protected $fillable = ['user_id', 'plan', 'status', 'trial_ends_at', 'current_period_end', 'notes', 'whatsapp', 'billing_interval', 'extra_workspaces', 'ai_credits_override'];

    protected function casts(): array
    {
        return ['trial_ends_at' => 'datetime', 'current_period_end' => 'datetime'];
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
