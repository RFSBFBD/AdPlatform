<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Single-row settings for the verification sender. Credentials are encrypted
 * at rest and never returned to the browser; only a masked hint is.
 */
class WhatsappSetting extends Model
{
    public const PROVIDER_NONE = 'none';
    public const PROVIDER_META = 'meta';
    public const PROVIDER_TWILIO = 'twilio';

    protected $fillable = [
        'provider',
        'test_mode',
        'meta_phone_number_id',
        'meta_template_name',
        'meta_template_lang',
        'meta_access_token',
        'twilio_account_sid',
        'twilio_auth_token',
        'twilio_from',
        'code_ttl_minutes',
    ];

    protected function casts(): array
    {
        return [
            'test_mode' => 'boolean',
            'meta_access_token' => 'encrypted',
            'twilio_auth_token' => 'encrypted',
            'code_ttl_minutes' => 'integer',
        ];
    }

    public static function current(): self
    {
        $row = self::query()->orderBy('id')->first();

        return $row ?? self::query()->create([
            'provider' => self::PROVIDER_NONE,
            'test_mode' => true,
        ]);
    }

    /** Safe payload for the admin panel: never the secrets themselves. */
    public function toSafeArray(): array
    {
        return [
            'provider' => $this->provider,
            'test_mode' => (bool) $this->test_mode,
            'meta_phone_number_id' => $this->meta_phone_number_id,
            'meta_template_name' => $this->meta_template_name,
            'meta_template_lang' => $this->meta_template_lang,
            'meta_access_token_set' => ! empty($this->meta_access_token),
            'meta_access_token_hint' => $this->hint($this->meta_access_token),
            'twilio_account_sid' => $this->twilio_account_sid,
            'twilio_auth_token_set' => ! empty($this->twilio_auth_token),
            'twilio_auth_token_hint' => $this->hint($this->twilio_auth_token),
            'twilio_from' => $this->twilio_from,
            'code_ttl_minutes' => (int) ($this->code_ttl_minutes ?: 10),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }

    private function hint(?string $value): ?string
    {
        if (empty($value)) {
            return null;
        }

        return '••••' . substr($value, -4);
    }
}
