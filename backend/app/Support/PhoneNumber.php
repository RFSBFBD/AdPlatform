<?php

namespace App\Support;

use libphonenumber\NumberParseException;
use libphonenumber\PhoneNumberFormat;
use libphonenumber\PhoneNumberUtil;

/**
 * Country-aware phone check. A number is accepted only when it carries a
 * country code and is a valid number for that country, and it is stored in a
 * single shape: E.164 (+201055370118).
 */
class PhoneNumber
{
    /** @return array{number:string,country:string,country_code:string}|null */
    public static function inspect(?string $raw): ?array
    {
        $value = trim((string) $raw);
        if ($value === '') {
            return null;
        }

        if (str_starts_with($value, '00')) {
            $value = '+' . substr($value, 2);
        }

        // The country code is mandatory: a bare local number is never guessed.
        if (! str_starts_with($value, '+')) {
            return null;
        }

        try {
            $util = PhoneNumberUtil::getInstance();
            $number = $util->parse($value, null);
            if (! $util->isValidNumber($number)) {
                return null;
            }

            $region = $util->getRegionCodeForNumber($number);
            if (! is_string($region) || $region === '') {
                return null;
            }

            return [
                'number' => $util->format($number, PhoneNumberFormat::E164),
                'country' => $region,
                'country_code' => (string) $number->getCountryCode(),
            ];
        } catch (NumberParseException) {
            return null;
        }
    }

    public static function normalize(?string $raw): ?string
    {
        $info = self::inspect($raw);

        return $info['number'] ?? null;
    }
}
