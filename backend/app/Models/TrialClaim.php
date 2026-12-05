<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * A request for the free trial. Granted rows are the "already had a trial" ledger;
 * rejected rows are what the owner reviews in the admin panel.
 */
class TrialClaim extends Model
{
    public const OUTCOME_GRANTED = 'granted';
    public const OUTCOME_REJECTED = 'rejected';

    public const REASON_SAME_PHONE = 'same_phone';
    public const REASON_SAME_EMAIL = 'same_email';
    public const REASON_SAME_EMAIL_DOMAIN = 'same_email_domain';
    public const REASON_SAME_WEBSITE = 'same_website';
    public const REASON_RATE_LIMITED = 'rate_limited';

    protected $fillable = [
        'user_id',
        'phone_e164',
        'email',
        'email_domain',
        'website_domain',
        'ip',
        'outcome',
        'reason',
        'reason_detail',
        'granted_manually',
    ];

    protected function casts(): array
    {
        return ['granted_manually' => 'boolean'];
    }

    public static function reasonLabel(string $reason, string $locale = 'ar'): string
    {
        $ar = [
            self::REASON_SAME_PHONE => 'نفس رقم الواتساب استخدم تجربة قبل كده',
            self::REASON_SAME_EMAIL => 'نفس الإيميل استخدم تجربة قبل كده',
            self::REASON_SAME_EMAIL_DOMAIN => 'نفس دومين إيميل الشركة استخدم تجربة قبل كده',
            self::REASON_SAME_WEBSITE => 'نفس دومين موقع الشركة استخدم تجربة قبل كده',
            self::REASON_RATE_LIMITED => 'محاولات تسجيل كتير من نفس الـIP',
        ];
        $en = [
            self::REASON_SAME_PHONE => 'This WhatsApp number already used a trial',
            self::REASON_SAME_EMAIL => 'This email already used a trial',
            self::REASON_SAME_EMAIL_DOMAIN => 'This company email domain already used a trial',
            self::REASON_SAME_WEBSITE => 'This company website domain already used a trial',
            self::REASON_RATE_LIMITED => 'Too many sign-up attempts from the same IP',
        ];

        return ($locale === 'en' ? $en : $ar)[$reason] ?? $reason;
    }
}
