<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\ConnectedAdAccount;
use App\Models\PerformanceMetric;
use App\Models\User;
use App\Services\Advertising\AccountMetadataEvidence;
use App\Services\Advertising\MetricOperand;
use App\Services\Analytics\OutcomeSemanticGuard;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/**
 * An agency that runs its own ads has accounts but no client records. Its report is the
 * workspace-wide one: every connected account, same recorded figures and gaps as the
 * per-client report, no client needed.
 */
class PortfolioReportTest extends TestCase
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

    private function acct(User $u, string $provider, string $ext, ?int $clientId): ConnectedAdAccount
    {
        return ConnectedAdAccount::withoutGlobalScopes()->create([
            'user_id' => $u->id, 'client_id' => $clientId, 'provider' => $provider,
            'external_account_id' => $ext, 'account_name' => "Secret name $ext", 'currency' => 'USD',
            'timezone' => 'UTC', 'access_token' => 't', 'status' => 'active',
        ]);
    }

    /**
     * The coverage query withholds every total unless each row carries its provider's operand
     * evidence: MetricScopeGuard -> MetaDefinitionTransitionGuard for Meta rows, and the
     * normalization/account-discovery versions for the other providers. A row without that
     * evidence is "not a number we may add up", so the fixture has to record it.
     */
    private function row(ConnectedAdAccount $a, string $date, float $spend, float $value): void
    {
        PerformanceMetric::create([
            'connected_ad_account_id' => $a->id,
            'provider' => $a->provider,
            'date' => $date,
            'spend' => $spend,
            'impressions' => 100,
            'clicks' => 5,
            'conversions' => 1,
            'conversion_value' => $value,
            'currency' => 'USD',
            'metadata' => $this->operandEvidence($a->provider),
        ]);
    }

    /** Operand/outcome evidence exactly as the importers write it. */
    private function operandEvidence(string $provider): array
    {
        return [
            'outcome_contract' => [
                'version' => OutcomeSemanticGuard::VERSION,
                'provider' => $provider,
                'count_metric' => 'synthetic-purchase',
                'value_metric' => 'synthetic-purchase-value',
                'attribution_basis' => 'synthetic-only',
                'value_truth' => 'provider_reported_not_verified_sales',
                'cross_source_equivalence' => false,
            ],
            'normalization_version' => MetricOperand::VERSION,
            'account_metadata_source' => AccountMetadataEvidence::VERSION,
            'metric_definition' => [
                'version' => 'meta-pixel-purchase-1',
                'normalization' => 'strict-meta-operands-1',
                'account_metadata_source' => 'meta-discovery-explicit-1',
                'conversion' => 'offsite_conversion.fb_pixel_purchase',
                'value' => 'offsite_conversion.fb_pixel_purchase',
            ],
        ];
    }

    public function test_owner_with_accounts_and_no_clients_gets_every_connected_account(): void
    {
        $o = $this->user('pf-o1@example.test', 'Agency');
        $meta = $this->acct($o, 'meta', 'pf_m1', null);
        $google = $this->acct($o, 'google', 'pf_g1', null);
        $day = Carbon::now()->subDays(2)->format('Y-m-d');
        $this->row($meta, $day, 40, 120);
        $this->row($google, $day, 10, 25);

        $res = $this->as($o)->getJson('/api/v1/reports/portfolio?days=7')->assertOk();
        $res->assertJsonPath('data.scope', 'portfolio')
            ->assertJsonPath('data.days', 7)
            ->assertJsonPath('data.connected_accounts', 2)
            ->assertJsonPath('data.budget', null);

        $platforms = collect($res->json('data.platforms'))->keyBy('provider');
        $this->assertSame('data_available', $platforms['meta']['status']);
        $this->assertSame(40.0, (float) $platforms['meta']['totals_by_currency']['USD']['spend']);
        $this->assertSame(10.0, (float) $platforms['google']['totals_by_currency']['USD']['spend']);
        $this->assertFalse($platforms->has('tiktok'), 'a platform with no connected account must not appear');

        $body = $res->getContent();
        $this->assertStringNotContainsString('Secret name', $body);
        $this->assertStringNotContainsString('pf_m1', $body);
        $this->assertNull(\App\Models\Scopes\ClientWorkspaceScope::current(), 'the workspace scope must not leak between requests');
    }

    public function test_days_are_validated_and_another_tenant_never_appears(): void
    {
        $o = $this->user('pf-o2@example.test', 'Agency');
        $other = $this->user('pf-o3@example.test', 'Agency');
        $mine = $this->acct($o, 'meta', 'pf_m2', null);
        $theirs = $this->acct($other, 'meta', 'pf_m3', null);
        $day = Carbon::now()->subDays(2)->format('Y-m-d');
        $this->row($mine, $day, 7, 14);
        $this->row($theirs, $day, 999, 9999);

        $this->as($o)->getJson('/api/v1/reports/portfolio?days=5')->assertStatus(422);

        $res = $this->as($o)->getJson('/api/v1/reports/portfolio')->assertOk();
        $res->assertJsonPath('data.connected_accounts', 1);
        $this->assertSame(7.0, (float) $res->json('data.platforms.0.totals_by_currency.USD.spend'));
    }

    public function test_a_restricted_member_sees_only_the_clients_they_are_allowed(): void
    {
        $o = $this->user('pf-o4@example.test', 'Agency');
        $a = Client::create(['user_id' => $o->id, 'name' => 'Allowed']);
        $b = Client::create(['user_id' => $o->id, 'name' => 'Not allowed']);
        $viewer = $this->user('pf-v1@example.test', 'Viewer', $o);
        \DB::table('client_user')->insert(['user_id' => $viewer->id, 'client_id' => $a->id]);
        $day = Carbon::now()->subDays(1)->format('Y-m-d');
        $this->row($this->acct($o, 'meta', 'pf_m4', $a->id), $day, 5, 10);
        $this->row($this->acct($o, 'google', 'pf_g4', $b->id), $day, 50, 100);
        $this->row($this->acct($o, 'tiktok', 'pf_t4', null), $day, 500, 1000);

        $res = $this->as($viewer)->getJson('/api/v1/reports/portfolio')->assertOk();
        $platforms = collect($res->json('data.platforms'))->keyBy('provider');
        $this->assertTrue($platforms->has('meta'));
        $this->assertFalse($platforms->has('google'), 'another client\'s account must not appear');
        $this->assertFalse($platforms->has('tiktok'), 'unassigned accounts are outside a restricted member\'s scope');
        $res->assertJsonPath('data.connected_accounts', 1);
    }

    public function test_an_empty_workspace_says_zero_accounts_instead_of_inventing_figures(): void
    {
        $o = $this->user('pf-o5@example.test', 'Agency');

        $res = $this->as($o)->getJson('/api/v1/reports/portfolio')->assertOk();
        $res->assertJsonPath('data.connected_accounts', 0);
        $this->assertSame([], $res->json('data.platforms'));
    }
}
