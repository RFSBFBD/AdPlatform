<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SiteTrackingTest extends TestCase
{
    use DatabaseTransactions;

    private function ev(string $v, string $e, array $x = []): array
    {
        return array_merge(['visitor_id' => $v, 'event' => $e, 'page' => 'welcome', 'lang' => 'en'], $x);
    }

    public function test_ingest_is_anonymous_and_validated(): void
    {
        $this->postJson('/api/v1/track', ['events' => [$this->ev('visitor-aaaa1', 'page_view')]])->assertStatus(202);
        $this->postJson('/api/v1/track', ['events' => [$this->ev('visitor-aaaa1', 'click', ['target' => 'evil'])]])->assertStatus(422);
        $this->postJson('/api/v1/track', ['events' => [$this->ev('visitor-aaaa1', 'scroll', ['depth' => 33])]])->assertStatus(422);
        $this->postJson('/api/v1/track', ['events' => [$this->ev('bad id!', 'page_view')]])->assertStatus(422);
        $cols = array_map(fn ($c) => $c->name ?? $c->column_name, DB::select("select column_name from information_schema.columns where table_name='site_events'"));
        $this->assertNotContains('ip', $cols);
        $this->assertNotContains('user_agent', $cols);
        $this->assertSame(1, DB::table('site_events')->count());
    }

    public function test_summary_shows_where_visitors_stop_and_is_owner_only(): void
    {
        (new RoleAndPermissionSeeder())->run();
        config(['platform.admin_emails' => ['boss2@example.com']]);
        $this->postJson('/api/v1/track', ['events' => [
            $this->ev('visitor-aaaa1', 'page_view'), $this->ev('visitor-aaaa1', 'scroll', ['depth' => 25]),
            $this->ev('visitor-aaaa1', 'scroll', ['depth' => 50]), $this->ev('visitor-aaaa1', 'click', ['target' => 'signin_hero']),
            $this->ev('visitor-bbbb2', 'page_view'), $this->ev('visitor-bbbb2', 'scroll', ['depth' => 25]),
            $this->ev('visitor-cccc3', 'page_view'),
        ]])->assertStatus(202);

        $agency = User::create(['name' => 'a', 'email' => 'ag@example.com', 'password' => 'Password123!', 'status' => 'active']);
        $agency->assignRole('Admin');
        Sanctum::actingAs($agency);
        $this->getJson('/api/v1/platform/site-analytics')->assertStatus(403);

        $boss = User::create(['name' => 'b', 'email' => 'boss2@example.com', 'password' => 'Password123!', 'status' => 'active']);
        $boss->assignRole('Owner');
        Sanctum::actingAs($boss);
        $r = $this->getJson('/api/v1/platform/site-analytics')->assertOk();
        $r->assertJsonPath('data.visitors', 3)
            ->assertJsonPath('data.scroll_reach.25', 2)
            ->assertJsonPath('data.scroll_reach.50', 1)
            ->assertJsonPath('data.funnel.3.visitors', 1)
            ->assertJsonPath('data.clicks.signin_hero.clicks', 1);
    }
}
