<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ApprovalRequest extends Model
{
    public const DRAFT = 'draft';
    public const PENDING_INTERNAL = 'pending_internal';
    public const PENDING_CLIENT = 'pending_client';
    public const APPROVED = 'approved';

    protected $fillable = ['client_id', 'created_by', 'title', 'body', 'status', 'last_note', 'decided_at'];

    protected $casts = ['decided_at' => 'datetime'];

    public function events()
    {
        return $this->hasMany(ApprovalEvent::class)->orderBy('id');
    }

    public function client()
    {
        return $this->belongsTo(Client::class);
    }

    /** Record a step: who, what, when. */
    public function log(string $action, string $actorType, ?int $userId, ?string $label, ?string $note = null): void
    {
        ApprovalEvent::create([
            'approval_request_id' => $this->id, 'actor_type' => $actorType, 'actor_user_id' => $userId,
            'actor_label' => $label, 'action' => $action, 'note' => $note, 'created_at' => now(),
        ]);
    }
}
