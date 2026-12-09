<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Append-only log: who did what to a post, when, and why it failed. Never rewritten. */
class SocialPublishEvent extends Model
{
    use HasFactory;

    protected $fillable = ['post_id', 'target_id', 'event', 'detail', 'actor'];

    protected $casts = ['detail' => 'array'];

    public function post(): BelongsTo
    {
        return $this->belongsTo(SocialPost::class, 'post_id');
    }
}
