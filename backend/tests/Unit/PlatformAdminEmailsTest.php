<?php

namespace Tests\Unit;

use App\Support\PlatformAdminEmails;
use PHPUnit\Framework\TestCase;

/** The admin list and the bootstrap address, resolved from values an environment can leave blank. */
class PlatformAdminEmailsTest extends TestCase
{
    public function test_a_blank_platform_list_falls_through_to_the_bootstrap_address(): void
    {
        $this->assertSame(['boss@example.com'], PlatformAdminEmails::parse('', 'boss@example.com'));
    }

    public function test_both_blank_lands_on_the_documented_default(): void
    {
        $this->assertSame(['admin@adplatform.local'], PlatformAdminEmails::parse('', ''));
        $this->assertSame(['admin@adplatform.local'], PlatformAdminEmails::parse(null, null));
    }

    public function test_a_list_is_trimmed_deduplicated_and_blank_entries_dropped(): void
    {
        $this->assertSame(
            ['a@example.com', 'b@example.com'],
            PlatformAdminEmails::parse(' a@example.com , ,b@example.com,a@example.com ', 'ignored@example.com')
        );
    }

    public function test_a_blank_bootstrap_address_becomes_the_default(): void
    {
        $this->assertSame('admin@adplatform.local', PlatformAdminEmails::bootstrapEmail('   '));
        $this->assertSame('admin@adplatform.local', PlatformAdminEmails::bootstrapEmail(null));
        $this->assertSame('real@example.com', PlatformAdminEmails::bootstrapEmail(' real@example.com '));
    }

    public function test_only_a_usable_address_may_own_the_platform(): void
    {
        $this->assertTrue(PlatformAdminEmails::isUsableEmail('real@example.com'));
        $this->assertFalse(PlatformAdminEmails::isUsableEmail(''));
        $this->assertFalse(PlatformAdminEmails::isUsableEmail('not-an-email'));
        $this->assertFalse(PlatformAdminEmails::isUsableEmail('owner@localhost'));
    }
}
