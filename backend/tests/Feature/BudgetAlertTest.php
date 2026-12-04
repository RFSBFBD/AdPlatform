<?php

namespace Tests\Feature;

use App\Models\Alert;
use App\Models\Client;
use App\Models\ConnectedAdAccount;
use App\Models\User;
use App\Services\Alerts\BudgetAlertService;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class BudgetAlertTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
    }

    private function user(string $email, string $role, ?User $owner = null): User
    {
        $u = User::create(['name' => ucfirst($role), 'email' => $email, 'password' => bcrypt('password123'), 'status' => 'active', 'agency_owner_id' => $owner?->id]);
        $u->syncRoles([$role]);

        return $u;
    }

    private function as(User $u): static
    {
        $this->defaultHeaders = [];
        app('auth')->forgetGuards();

        return $this->actingAs($u, 'sanctum');
    }

    private function spend(User $o, Client $c, string $ext, string $date, float $amount, string $cur = 'EGP'): void
    {
        $a = ConnectedAdAccount::withoutGlobalScopes()->firstOrCreate(['user_id' => $o->id, 'provider' => 'meta', 'external_account_id' => $ext], ['client_id' => $c->id, 'account_name' => 'n', 'currency' => $cur, 'timezone' => 'UTC', 'access_token' => 't', 'status' => 'active']);
        \DB::table('performance_metrics')->insert(['connected_ad_account_id' => $a->id, 'provider' => 'meta', 'date' => $date, 'spend' => $amount, 'impressions' => 1, 'clicks' => 1, 'conversions' => 0, 'currency' => $cur, 'created_at' => now(), 'updated_at' => now()]);
    }

    public function test_warn_then_cap_alerts_are_raised_once_per_month_in_the_rule_currency_only(): void
    {
        $o = $this->user('al-o@example.test', 'Agency');
        $c = Client::create(['user_id' => $o->id, 'name' => 'A']);
        $this->as($o)->putJson("/api/v1/clients/{$c->id}/alert-rule", ['monthly_cap' => 1000, 'currency' => 'egp'])->assertOk()->assertJsonPath('data.currency', 'EGP');
        $now = Carbon::parse('2026-12-20 10:00:00');
        $this->spend($o, $c, 'x1', '2026-12-05', 700);
        $this->spend($o, $c, 'x2', '2026-11-28', 5000); // last month, never counted
        $this->spend($o, $c, 'x3', '2026-12-06', 999, 'USD'); // other currency, never converted
        $svc = app(BudgetAlertService::class);
        $this->assertCount(0, $svc->evaluate(null, $now));
        $this->spend($o, $c, 'x1', '2026-12-10', 100); // 800 = 80 percent
        $this->assertSame(['warn'], array_map(fn ($a) => $a->kind, $svc->evaluate(null, $now)));
        $this->assertCount(0, $svc->evaluate(null, $now)); // idempotent
        $this->spend($o, $c, 'x1', '2026-12-12', 250); // 1050
        $this->assertSame(['cap'], array_map(fn ($a) => $a->kind, $svc->evaluate(null, $now)));
        $this->assertSame(2, Alert::where('client_id', $c->id)->count());
        $show = $svc->monthToDate(\App\Models\AlertRule::where('client_id', $c->id)->first(), $now);
        $this->assertSame(['USD'], $show['other_currencies']);
        // next month starts fresh
        $this->assertCount(0, $svc->evaluate(null, Carbon::parse('2027-01-03')));
    }

    public function test_permissions_and_isolation(): void
    {
        $o = $this->user('al-o2@example.test', 'Agency');
        $o2 = $this->user('al-o3@example.test', 'Agency');
        $viewer = $this->user('al-v@example.test', 'Viewer', $o);
        $c = Client::create(['user_id' => $o->id, 'name' => 'A']);
        $other = Client::create(['user_id' => $o->id, 'name' => 'B']);
        $this->as($viewer)->putJson("/api/v1/clients/{$c->id}/alert-rule", ['monthly_cap' => 10, 'currency' => 'EGP'])->assertStatus(403);
        $this->as($o2)->putJson("/api/v1/clients/{$c->id}/alert-rule", ['monthly_cap' => 10, 'currency' => 'EGP'])->assertStatus(404);
        $this->as($o)->putJson("/api/v1/clients/{$c->id}/alert-rule", ['monthly_cap' => 0, 'currency' => 'EGP'])->assertStatus(422);
        $this->as($o)->putJson("/api/v1/clients/{$c->id}/alert-rule", ['monthly_cap' => 10, 'currency' => 'EGP'])->assertOk();
        $this->as($o)->putJson("/api/v1/clients/{$other->id}/alert-rule", ['monthly_cap' => 10, 'currency' => 'EGP'])->assertOk();
        $this->spend($o, $c, 'y1', now()->toDateString(), 50);
        $this->spend($o, $other, 'y2', now()->toDateString(), 50);
        $this->as($o)->postJson('/api/v1/alerts/evaluate')->assertOk()->assertJsonPath('data.new_alerts', 4);
        $this->as($viewer)->postJson('/api/v1/alerts/evaluate')->assertStatus(403);
        $this->as($o)->getJson('/api/v1/alerts')->assertJsonCount(4, 'data');
        // a member limited to one client sees only that client's alerts and cannot mark the other's
        $m = $this->user('al-m@example.test', 'Analyst', $o);
        \DB::table('client_user')->insert(['user_id' => $m->id, 'client_id' => $c->id]);
        $this->as($m)->getJson('/api/v1/alerts')->assertJsonCount(2, 'data');
        $otherAlert = Alert::where('client_id', $other->id)->first();
        $this->as($m)->postJson("/api/v1/alerts/{$otherAlert->id}/read")->assertStatus(404);
        $this->as($m)->postJson('/api/v1/alerts/'.Alert::where('client_id', $c->id)->first()->id.'/read')->assertOk();
        $this->assertNotNull(Alert::where('client_id', $c->id)->whereNotNull('read_at')->first());
        $this->assertCount(0, $o2->tenantId() === $o->tenantId() ? [1] : []);
        $this->as($o2)->getJson('/api/v1/alerts')->assertJsonCount(0, 'data');
    }

    public function test_agency_report_endpoint_carries_figures_and_budget_and_respects_access(): void
    {
        $o = $this->user('al-o9@example.test', 'Agency');
        $o2 = $this->user('al-o10@example.test', 'Agency');
        $viewer = $this->user('al-v9@example.test', 'Viewer', $o);
        $c = Client::create(['user_id' => $o->id, 'name' => 'Rep Client']);
        $this->as($o)->putJson("/api/v1/clients/{$c->id}/alert-rule", ['monthly_cap' => 100, 'currency' => 'EGP'])->assertOk();
        $this->spend($o, $c, 'r1', now()->toDateString(), 90);
        $this->as($o)->postJson('/api/v1/alerts/evaluate')->assertOk();
        $res = $this->as($viewer)->getJson("/api/v1/clients/{$c->id}/report?days=7")->assertOk();
        $res->assertJsonPath('data.client.name', 'Rep Client')->assertJsonPath('data.days', 7)->assertJsonPath('data.budget.month_to_date.spend', 90)->assertJsonPath('data.budget.alerts.0.kind', 'warn');
        $this->as($o2)->getJson("/api/v1/clients/{$c->id}/report")->assertStatus(404);
        $this->as($o)->getJson("/api/v1/clients/{$c->id}/report?days=5")->assertStatus(422);
    }

    public function test_cron_endpoint_is_hidden_without_the_exact_token(): void
    {
        putenv('CRON_TOKEN');
        $this->postJson('/api/v1/internal/cron/alerts')->assertStatus(404);
        putenv('CRON_TOKEN='.str_repeat('a', 40));
        $_ENV['CRON_TOKEN'] = str_repeat('a', 40);
        $this->postJson('/api/v1/internal/cron/alerts', [], ['Authorization' => 'Bearer wrong'])->assertStatus(404);
        $this->postJson('/api/v1/internal/cron/alerts', [], ['Authorization' => 'Bearer '.str_repeat('a', 40)])->assertOk()->assertJsonStructure(['new_alerts']);
        putenv('CRON_TOKEN');
        unset($_ENV['CRON_TOKEN']);
    }

    public function test_report_schedule_becomes_a_notice_when_due_with_permissions_and_isolation(): void
    {
        $o = $this->user('rs-o@example.test', 'Agency');
        $c = Client::create(['user_id' => $o->id, 'name' => 'A']);
        $viewer = $this->user('rs-v@example.test', 'Viewer', $o);
        $o2 = $this->user('rs-o2@example.test', 'Agency');
        $this->as($viewer)->putJson("/api/v1/clients/{$c->id}/report-schedule", ['frequency' => 'weekly', 'days' => 7])->assertStatus(403);
        $this->as($o2)->putJson("/api/v1/clients/{$c->id}/report-schedule", ['frequency' => 'weekly', 'days' => 7])->assertStatus(404);
        $this->as($o)->putJson("/api/v1/clients/{$c->id}/report-schedule", ['frequency' => 'daily', 'days' => 7])->assertStatus(422);
        $this->as($o)->putJson("/api/v1/clients/{$c->id}/report-schedule", ['frequency' => 'weekly', 'days' => 7])->assertOk();
        $this->as($o)->getJson('/api/v1/report-notices')->assertJsonCount(0, 'data');
        $this->assertSame(0, app(\App\Services\Alerts\ReportScheduleService::class)->runDue());
        Carbon::setTestNow(now()->addDays(15));
        $this->assertSame(1, app(\App\Services\Alerts\ReportScheduleService::class)->runDue());
        $n = $this->as($o)->getJson('/api/v1/report-notices')->assertJsonCount(1, 'data')->json('data.0');
        $this->as($viewer)->getJson('/api/v1/report-notices')->assertJsonCount(1, 'data'); // viewers may read notices
        $this->as($o2)->postJson("/api/v1/report-notices/{$n['id']}/seen")->assertStatus(404);
        $this->as($o)->postJson("/api/v1/report-notices/{$n['id']}/seen")->assertOk();
        $this->as($o)->getJson('/api/v1/report-notices')->assertJsonCount(0, 'data');
        Carbon::setTestNow();
    }
}
