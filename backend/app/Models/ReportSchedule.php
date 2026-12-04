<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ReportSchedule extends Model
{
    protected $fillable = ['client_id', 'created_by', 'frequency', 'days', 'active', 'next_run_at', 'ready_at', 'seen_at'];

    protected $casts = ['days' => 'integer', 'active' => 'boolean', 'next_run_at' => 'datetime', 'ready_at' => 'datetime', 'seen_at' => 'datetime'];
}
