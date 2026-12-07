<?php

namespace App\Support;

use Illuminate\Validation\Rules\Password;

/**
 * One rule for every password a person chooses for themselves: long enough to
 * matter, mixed case, at least one digit and one symbol.
 *
 * Only gates what may be set. Existing stored passwords are never re-checked,
 * so nobody is locked out by a policy change.
 */
class PasswordPolicy
{
    public const MIN_LENGTH = 12;

    /**
     * Rules for a form that also asks for the password twice.
     *
     * @return array<int, mixed>
     */
    public static function confirmedRules(): array
    {
        return ['required', 'string', 'confirmed', self::rule()];
    }

    /**
     * Rules for a single password field (no confirmation in the form).
     *
     * @return array<int, mixed>
     */
    public static function rules(): array
    {
        return ['required', 'string', self::rule()];
    }

    public static function rule(): Password
    {
        return Password::min(self::MIN_LENGTH)->mixedCase()->numbers()->symbols();
    }
}
