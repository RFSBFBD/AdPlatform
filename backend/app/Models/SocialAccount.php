<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * One social account a tenant has connected. The provider token is encrypted at rest; nothing
 * in this model ever returns it in an API payload (see SocialController::presentAccount).
 */
class SocialAccount extends Model
{
    use HasFactory;

    public const STATUS_CONNECTED = 'connected';
    public const STATUS_EXPIRED = 'expired';
    public const STATUS_REVOKED = 'revoked';

    /** Who answers comments on this account: nobody, the AI suggests and a person sends, or the AI answers. */
    public const AI_COMMENTS_OFF = 'off';
    public const AI_COMMENTS_SUGGEST = 'suggest';
    public const AI_COMMENTS_AUTO = 'auto';

    public const AI_COMMENT_MODES = [self::AI_COMMENTS_OFF, self::AI_COMMENTS_SUGGEST, self::AI_COMMENTS_AUTO];

    protected $fillable = [
        'user_id', 'provider', 'account_type', 'provider_account_id', 'name', 'handle',
        'access_token', 'refresh_token', 'token_expires_at', 'capabilities', 'status', 'ai_comment_mode',
    ];

    public const ACCOUNT_FACEBOOK_PAGE = 'facebook_page';
    public const ACCOUNT_INSTAGRAM = 'instagram_business';
    public const ACCOUNT_TYPES = [self::ACCOUNT_FACEBOOK_PAGE, self::ACCOUNT_INSTAGRAM];

    protected $hidden = ['access_token', 'refresh_token'];

    /** Instagram publishes through a media container, so it needs an image and a second call. */
    public function isInstagram(): bool
    {
        return $this->account_type === self::ACCOUNT_INSTAGRAM;
    }

    /** The AI answers nothing until the owner says so, including on a row built in memory. */
    protected $attributes = ['ai_comment_mode' => self::AI_COMMENTS_OFF];

    protected $casts = [
        'access_token' => 'encrypted',
        'refresh_token' => 'encrypted',
        'token_expires_at' => 'datetime',
        'capabilities' => 'array',
    ];

    public function targets(): HasMany
    {
        return $this->hasMany(SocialPostTarget::class);
    }
}
