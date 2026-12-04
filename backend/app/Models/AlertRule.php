<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AlertRule extends Model
{
    protected $fillable = ['client_id', 'created_by', 'monthly_cap', 'currency', 'warn_percent', 'active'];

    protected $casts = ['monthly_cap' => 'float', 'warn_percent' => 'integer', 'active' => 'boolean'];
}
