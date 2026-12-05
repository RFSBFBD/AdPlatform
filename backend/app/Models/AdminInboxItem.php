<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AdminInboxItem extends Model
{
    public const TYPE_FEATURE_SUGGESTION = 'feature_suggestion';
    public const TYPE_PASSWORD_RESET_REQUEST = 'password_reset_request';
    public const TYPE_VERIFICATION_CODE = 'verification_code';
    public const TYPE_MAIL_TRANSPORT = 'mail_transport';

    public const STATUS_NEW = 'new';
    public const STATUS_READ = 'read';
    public const STATUS_ARCHIVED = 'archived';

    protected $fillable = ['type', 'name', 'email', 'message', 'status', 'user_id'];
}
