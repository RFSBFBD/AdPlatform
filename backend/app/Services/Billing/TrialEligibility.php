<?php

namespace App\Services\Billing;

use App\Models\TrialClaim;

/**
 * Decides whether a sign-up may start the free trial right away.
 *
 * "Same company" means any match on: the WhatsApp number in E.164, the email
 * address, the company email domain (never a free mailbox provider), or the
 * company website domain. The IP address is never identity: it only feeds the
 * sign-up rate limit and the rejected-attempt log.
 */
class TrialEligibility
{
    /** Free mailbox providers: their domain says nothing about the company behind it. */
    public const FREE_EMAIL_DOMAINS = [
        'gmail.com', 'googlemail.com', 'outlook.com', 'outlook.sa', 'hotmail.com', 'live.com', 'msn.com',
        'yahoo.com', 'ymail.com', 'icloud.com', 'me.com', 'mac.com', 'protonmail.com', 'proton.me',
        'gmx.com', 'gmx.net', 'mail.com', 'yandex.com', 'yandex.ru', 'zoho.com', 'aol.com',
        'fastmail.com', 'hey.com', 'tutanota.com', 'tuta.io', 'mail.ru', 'windowslive.com',
    ];

    /** Lower-cased host of a website or domain, without scheme, path or a leading www. */
    public static function normalizeDomain(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }
        $v = strtolower(trim($value));
        if ($v === '') {
            return null;
        }
        if (! str_contains($v, '://')) {
            $v = 'https://' . $v;
        }
        $host = parse_url($v, PHP_URL_HOST);
        if (! is_string($host) || $host === '') {
            return null;
        }
        $host = preg_replace('/^www\./', '', strtolower($host));

        return str_contains($host, '.') ? $host : null;
    }

    /**
     * The address as the trial ledger stores and compares it: lower-case, the
     * +tag removed everywhere, and dots removed for Gmail, so a+1@gmail.com and
     * a.b@gmail.com both resolve to the same person.
     */
    public static function canonicalEmail(?string $email): string
    {
        $email = strtolower(trim((string) $email));
        if ($email === '' || ! str_contains($email, '@')) {
            return $email;
        }
        [$local, $domain] = explode('@', $email, 2);
        $plus = strpos($local, '+');
        if ($plus !== false) {
            $local = substr($local, 0, $plus);
        }
        if (in_array($domain, ['gmail.com', 'googlemail.com'], true)) {
            $local = str_replace('.', '', $local);
            $domain = 'gmail.com';
        }

        return $local . '@' . $domain;
    }

    /** The company email domain, or null for a free mailbox provider. */
    public static function emailDomain(?string $email): ?string
    {
        if (! $email || ! str_contains($email, '@')) {
            return null;
        }
        $domain = strtolower(trim(substr($email, strrpos($email, '@') + 1)));
        if ($domain === '' || in_array($domain, self::FREE_EMAIL_DOMAINS, true)) {
            return null;
        }

        return $domain;
    }

    /**
     * @return array{eligible:bool,reasons:string[],email_domain:?string,website_domain:?string}
     */
    public static function check(string $phoneE164, string $email, ?string $website = null): array
    {
        $email = self::canonicalEmail($email);
        $emailDomain = self::emailDomain($email);
        $websiteDomain = self::normalizeDomain($website);

        $reasons = [];
        $granted = fn () => TrialClaim::query()->where('outcome', TrialClaim::OUTCOME_GRANTED);

        if ($phoneE164 !== '' && $granted()->where('phone_e164', $phoneE164)->exists()) {
            $reasons[] = TrialClaim::REASON_SAME_PHONE;
        }
        if ($email !== '' && $granted()->where('email', $email)->exists()) {
            $reasons[] = TrialClaim::REASON_SAME_EMAIL;
        }
        if ($emailDomain !== null && $granted()->where('email_domain', $emailDomain)->exists()) {
            $reasons[] = TrialClaim::REASON_SAME_EMAIL_DOMAIN;
        }
        if ($websiteDomain !== null && $granted()->where('website_domain', $websiteDomain)->exists()) {
            $reasons[] = TrialClaim::REASON_SAME_WEBSITE;
        }

        return [
            'eligible' => $reasons === [],
            'reasons' => $reasons,
            'email_domain' => $emailDomain,
            'website_domain' => $websiteDomain,
        ];
    }
}
