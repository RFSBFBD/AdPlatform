<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** One saved assistant chat. Always read through user_id, never by id alone. */
class AssistantConversation extends Model
{
    protected $fillable = ['user_id', 'title'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function messages(): HasMany
    {
        return $this->hasMany(AssistantMessage::class, 'conversation_id')->orderBy('id');
    }

    /** The conversation that belongs to this user, or nothing. Another owner's id is a 404, not a 403. */
    public static function ownedBy(int $userId, int $id): self
    {
        return self::where('user_id', $userId)->whereKey($id)->firstOrFail();
    }
}
