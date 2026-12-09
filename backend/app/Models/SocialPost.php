<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A post an agency writes for its own pages (or a client's). Status only moves forward through
 * SocialPublishingService; nothing else writes it.
 */
class SocialPost extends Model
{
    use HasFactory;

    public const STATUS_DRAFT = 'draft';
    public const STATUS_APPROVED = 'approved';
    public const STATUS_SCHEDULED = 'scheduled';
    public const STATUS_PUBLISHING = 'publishing';
    public const STATUS_PUBLISHED = 'published';
    public const STATUS_PARTIAL = 'partial';
    public const STATUS_FAILED = 'failed';

    /** The default: the AI may only propose. A person approves before anything goes out. */
    public const AI_SUGGEST = 'suggest';

    /** The explicit switch the user flips when they want the AI to publish on its own. */
    public const AI_AUTOPUBLISH = 'autopublish';

    protected $fillable = [
        'user_id', 'client_id', 'created_by', 'title', 'body', 'media', 'status',
        'ai_mode', 'ai_suggestion', 'scheduled_at', 'approved_by', 'approved_at', 'published_at',
    ];

    protected $casts = [
        'media' => 'array',
        'ai_suggestion' => 'array',
        'scheduled_at' => 'datetime',
        'approved_at' => 'datetime',
        'published_at' => 'datetime',
    ];

    public function targets(): HasMany
    {
        return $this->hasMany(SocialPostTarget::class, 'post_id');
    }

    public function events(): HasMany
    {
        return $this->hasMany(SocialPublishEvent::class, 'post_id')->latest();
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function isApproved(): bool
    {
        return $this->approved_at !== null;
    }
}
