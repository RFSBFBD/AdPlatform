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

    /** The SaaS operator: an Owner whose email is listed in config('platform.admin_emails'). */
    public function isPlatformAdmin(): bool
    {
        return $this->hasRole('Owner')
            && in_array(strtolower($this->email), array_map('strtolower', config('platform.admin_emails', [])), true);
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
    public function markSubscriptionExpiredIfPastDue(): bool
    {
        if ($this->isPlatformAdmin()) {
            return false;
        }

        $sub = $this->subscription;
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
