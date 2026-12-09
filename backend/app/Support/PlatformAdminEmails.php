<?php

namespace App\Support;

/**
 * Who may enter the owner admin panel, resolved from the environment.
 *
 * Both variables ship empty in .env.example, and an empty value is not the same as an unset one:
 * `env('X') ?: env('Y', 'default')` returns '' when X is set-but-empty and Y is unset-but-empty,
 * which used to leave the admin list empty and the panel unreachable for everyone. Empty values are
 * skipped here instead, and the last resort is the documented default.
 */
final class PlatformAdminEmails
{
    public const DEFAULT = 'admin@adplatform.local';

    /**
     * First non-empty list wins: PLATFORM_ADMIN_EMAILS, then ADMIN_BOOTSTRAP_EMAIL, then the default.
     *
     * @return string[]
     */
    public static function parse(?string ...$lists): array
    {
        foreach ($lists as $list) {
            $emails = array_values(array_unique(array_filter(array_map('trim', explode(',', (string) $list)))));

            if ($emails !== []) {
                return $emails;
            }
        }

        return [self::DEFAULT];
    }

    /** The address the bootstrap owner is created on: the configured one, or the documented default. */
    public static function bootstrapEmail(?string $email): string
    {
        $email = trim((string) $email);

        return $email !== '' ? $email : self::DEFAULT;
    }

    /** A bootstrap owner is only created on an address that can actually receive mail. */
    public static function isUsableEmail(string $email): bool
    {
        return filter_var(trim($email), FILTER_VALIDATE_EMAIL) !== false;
    }
}
