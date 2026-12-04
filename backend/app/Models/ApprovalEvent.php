<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ApprovalEvent extends Model
{
    public $timestamps = false;

    protected $fillable = ['approval_request_id', 'actor_type', 'actor_user_id', 'actor_label', 'action', 'note', 'created_at'];

    protected $casts = ['created_at' => 'datetime'];
}
