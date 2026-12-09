<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A provider callback as it arrived: verified or not, and what it said. */
class BillingEvent extends Model
{
    protected $fillable = [
        'user_id', 'driver', 'event_type', 'reference', 'status', 'verified', 'payload', 'received_at',
    ];

    protected $casts = [
        'verified' => 'boolean',
        'payload' => 'array',
        'received_at' => 'datetime',
    ];
}
