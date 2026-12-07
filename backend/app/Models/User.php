<?php

namespace App\Models;

use Illuminate\Auth\Passwords\CanResetPassword;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Str;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Permission\Traits\HasRoles;

class User extends Authenticatable
{
    use CanResetPassword, HasApiTokens, HasFactory, Notifiable, HasRoles, SoftDeletes;

    /**
     * The attributes that are mass assignable.
     *
     * @var array<int, string>
     */
    protected $fillable = [
        'name',
        'email',
        'password',
        'status',
        'uuid',
        'agency_owner_id',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var array<int, string>
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function ($user) {
            if (empty($user->uuid)) {
                $user->uuid = (string) Str::uuid();
            }
        });
    }

    public function subscription()
    {
        return $this->hasOne(AgencySubscription::class);
    }

    public function agencyOwner()
    {
        return $this->belongsTo(User::class, 'agency_owner_id');
    }

    /** A team member works inside another user's agency. */
    public function isMember(): bool
    {
        return $this->agency_owner_id !== null;
    }

    /** The id every agency-owned row (clients, accounts, runs, AI keys, credits) is stored under. */
    public function tenantId(): int
    {
        return (int) ($this->agency_owner_id ?? $this->id);
    }

    /** The agency owner whose plan, status and data this user works with (the user themself for an owner). */
    public function tenant(): User
    {
        return $this->isMember() ? ($this->agencyOwner ?? $this) : $this;
    }

    /** Client workspaces a member is limited to. null = all of the agency's clients. */
    public function restrictedClientIds(): ?array
    {
        if (! $this->isMember()) {
            return null;
        }
        $ids = \DB::table('client_user')->where('user_id', $this->id)->pluck('client_id')->map(fn ($i) => (int) $i)->all();

        return $ids === [] ? null : $ids;
    }

    /** The SaaS operator: an Owner whose email is listed in config('platform.admin_emails'). */
    public function isPlatformAdmin(): bool
    {
        return $this->hasRole('Owner')
            && in_array(strtolower($this->email), array_map('strtolower', config('platform.admin_emails', [])), true);
    }

    /** Name and only ability of the limited token a locked account gets so its waiting page can read its status. */
    public const STATUS_TOKEN_NAME = 'account-status';
    public const STATUS_TOKEN_ABILITY = 'account-status';

    /** Drop the limited status tokens, for the moment an account is activated. */
    public function revokeStatusTokens(): void
    {
        $this->tokens()->where('name', self::STATUS_TOKEN_NAME)->delete();
    }

    public function connectedAdAccounts()
    {
        return $this->hasMany(ConnectedAdAccount::class);
    }

    /**
     * Flip an active subscription whose paid period ended to 'expired' and revoke
     * the user's tokens. Platform admins and users without a subscription are
     * never affected. Returns true when the subscription was just expired.
     */
    /** True when the account's free trial ran out and it is waiting for a paid plan. */
    public function trialExpired(): bool
    {
        if ($this->isPlatformAdmin()) {
            return false;
        }
        $sub = $this->tenant()->subscription;

        return $sub !== null
            && $sub->plan === Plan::TRIAL_KEY
            && $sub->status === 'expired';
    }

    /**
     * Locks an account whose free trial has run out: the subscription goes to
     * "expired" and the account waits for a paid plan the platform owner approves.
     */
    public function expireTrialIfPast(): bool
    {
        if ($this->isPlatformAdmin()) {
            return false;
        }
        $sub = $this->tenant()->subscription;
        if (! $sub || $sub->status !== 'trial' || ! $sub->trial_ends_at) {
            return false;
        }
        if ($sub->trial_ends_at->isFuture()) {
            return false;
        }

        $sub->status = 'expired';
        $sub->save();

        if (! $this->isMember()) {
            $this->status = 'pending';
            $this->save();
        }
        $this->tokens()->delete();

        AuditLog::log('platform.trial_expired', $this->id, 'User', (string) $this->id, [
            'plan' => $sub->plan,
            'trial_ends_at' => $sub->trial_ends_at->toIso8601String(),
        ]);

        return true;
    }

    public function markSubscriptionExpiredIfPastDue(): bool
    {
        if ($this->isPlatformAdmin()) {
            return false;
        }

        $sub = $this->tenant()->subscription;
        if (! $sub || $sub->status !== 'active' || ! $sub->current_period_end) {
            return false;
        }
        if ($sub->current_period_end->isFuture()) {
            return false;
        }

        $sub->status = 'expired';
        $sub->save();
        $this->tokens()->delete();
        AuditLog::log('platform.subscription_expired', $this->id, 'User', (string) $this->id, [
            'plan' => $sub->plan,
            'current_period_end' => $sub->current_period_end->toIso8601String(),
        ]);

        return true;
    }
}
