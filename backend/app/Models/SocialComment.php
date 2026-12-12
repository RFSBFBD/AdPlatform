<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A comment that arrived from a provider. The inbox is where a person reads it and decides who answers. */
class SocialComment extends Model
{
    public const STATUS_RECEIVED = 'received';
    public const STATUS_ANSWERED = 'answered';
    public const STATUS_IGNORED = 'ignored';

    public const ANSWER_BY_OWNER = 'owner';
    public const ANSWER_BY_AI = 'ai';

    protected $fillable = [
        'user_id', 'social_account_id', 'provider', 'provider_comment_id', 'parent_provider_comment_id',
        'author_name', 'author_handle', 'body', 'posted_at', 'status', 'answer_by', 'ai_draft', 'reply_body', 'replied_at', 'meta',
    ];

    protected $casts = ['posted_at' => 'datetime', 'replied_at' => 'datetime', 'meta' => 'array'];

    public function account(): BelongsTo
    {
        return $this->belongsTo(SocialAccount::class, 'social_account_id');
    }
}
