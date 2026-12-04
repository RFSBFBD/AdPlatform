<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Alert extends Model
{
    public $timestamps = false;

    protected $fillable = ['client_id', 'alert_rule_id', 'kind', 'period', 'spend', 'cap', 'currency', 'read_at', 'created_at'];

    protected $casts = ['spend' => 'float', 'cap' => 'float', 'read_at' => 'datetime', 'created_at' => 'datetime'];
}
