<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AiConfig;
use App\Models\AiCreditEntry;
use App\Models\User;
use App\Services\Ai\AiManager;
use App\Services\Billing\AiCredits;
use App\Support\OutboundUrlGuard;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * AI Center for the platform owner.
 *
 * Two scopes that never mix:
 *  - platform: the model the owner's assistant uses. Its calls are paid by the platform's own
 *    key and never debit any customer's plan credits.
 *  - customer: the models each customer saved for their own account. Their calls are paid by
 *    that customer's plan credits.
 *
 * Every route sits inside the platform.admin group, so an agency account gets a 404 from the
 * endpoint itself, not a hidden button.
 */
class PlatformAiConfigController extends Controller
{
    /** Any provider name the owner wants (openai, anthropic, gemini, deepseek, openrouter, a private gateway…). */
    private const PROVIDER_RULE = ['required', 'string', 'min:2', 'max:40', 'regex:/^[a-z0-9][a-z0-9._-]*$/'];

    public function __construct(
        protected AiManager $aiManager,
        protected AiCredits $credits,
    ) {}

    /** Both scopes side by side: the platform rows the owner edits, and the customer rows he can see. */
    public function index(): JsonResponse
    {
        $platform = AiConfig::where('scope', AiConfig::SCOPE_PLATFORM)
            ->orderBy('provider')
            ->get()
            ->map(fn (AiConfig $c) => $c->toSafeArray())
            ->values()
            ->all();

        $customer = AiConfig::where('scope', AiConfig::SCOPE_CUSTOMER)
            ->with('user')
            ->orderBy('user_id')
            ->orderBy('provider')
            ->get()
            ->map(fn (AiConfig $c) => $c->toSafeArray() + [
                'user_id' => $c->user_id,
                'agency' => $c->user?->name,
                'email' => $c->user?->email,
            ])
            ->values()
            ->all();

        return response()->json(['success' => true, 'data' => [
            'platform' => $platform,
            'customer' => $customer,
        ]]);
    }

    /** Add or update one platform-scope provider. The key is stored encrypted and never returned. */
    public function upsert(Request $request, string $provider): JsonResponse
    {
        $request->merge(['provider' => strtolower($provider)]);

        $validated = $request->validate([
            'provider' => self::PROVIDER_RULE,
            'api_key' => ['nullable', 'string', 'min:3'],
            'model' => ['nullable', 'string', 'max:255'],
            'base_url' => ['nullable', 'string', 'max:500'],
            'is_active' => ['nullable', 'boolean'],
            'monthly_token_limit' => ['nullable', 'integer', 'min:1000'],
        ]);

        $owner = $request->user();

        // The owner's own customer-scope row for the same provider would collide with the
        // one-row-per-user-and-provider constraint, so it is refused instead of overwritten.
        $clash = AiConfig::where('user_id', $owner->tenantId())
            ->where('provider', $validated['provider'])
            ->where('scope', AiConfig::SCOPE_CUSTOMER)
            ->exists();

        if ($clash) {
            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'AI_SCOPE_CONFLICT',
                    'message' => "A customer-scope configuration for {$validated['provider']} already exists on this account. Remove it before adding a platform model for the same provider.",
                ],
            ], 422);
        }

        if (! empty($validated['base_url'])) {
            try {
                OutboundUrlGuard::assertPublicHttps($validated['base_url']);
            } catch (\InvalidArgumentException $e) {
                return response()->json([
                    'success' => false,
                    'message' => $e->getMessage(),
                    'error' => ['code' => 'AI_BASE_URL_NOT_ALLOWED', 'message' => $e->getMessage()],
                ], 422);
            }
        }

        $config = AiConfig::firstOrNew([
            'scope' => AiConfig::SCOPE_PLATFORM,
            'provider' => $validated['provider'],
        ]);
        $config->user_id = $owner->tenantId();

        if (! empty($validated['api_key'])) {
            $config->api_key = $validated['api_key'];
        }
        if (! empty($validated['model'])) {
            $config->model = $validated['model'];
        }
        if (array_key_exists('base_url', $validated)) {
            $meta = $config->metadata ?? [];
            $meta['base_url'] = $validated['base_url'];
            $config->metadata = $meta;
        }
        if (isset($validated['is_active'])) {
            $config->is_active = $validated['is_active'];
        }
        if (isset($validated['monthly_token_limit'])) {
            $config->monthly_token_limit = $validated['monthly_token_limit'];
        }

        $config->save();

        return response()->json([
            'success' => true,
            'message' => "Platform AI configuration for {$config->provider} saved.",
            'config' => $config->fresh()->toSafeArray(),
        ]);
    }

    public function destroy(string $provider): JsonResponse
    {
        $deleted = AiConfig::where('scope', AiConfig::SCOPE_PLATFORM)
            ->where('provider', strtolower($provider))
            ->delete();

        return response()->json([
            'success' => true,
            'message' => $deleted > 0
                ? "Platform AI configuration for {$provider} removed."
                : "No platform AI configuration for {$provider} existed.",
            'deleted' => $deleted,
        ]);
    }

    /** Ask the provider for one tiny answer, so the owner knows the key works before he relies on it. */
    public function test(string $provider): JsonResponse
    {
        $config = AiConfig::where('scope', AiConfig::SCOPE_PLATFORM)
            ->where('provider', strtolower($provider))
            ->firstOrFail();

        if (empty($config->api_key)) {
            return response()->json([
                'success' => false,
                'message' => "No API key is saved for {$provider}. Add the key, then test again.",
                'error' => ['code' => 'AI_KEY_NOT_CONFIGURED', 'message' => "No API key is saved for {$provider}. Add the key, then test again."],
            ], 422);
        }

        try {
            $result = $this->aiManager->testConnection($config);
        } catch (ConnectionException $e) {
            return response()->json([
                'success' => false,
                'message' => "Could not reach the {$provider} API. Check the endpoint URL and try again.",
                'error' => ['code' => 'AI_UPSTREAM_UNREACHABLE', 'message' => $e->getMessage()],
            ], 502);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => "The {$provider} API rejected the test.",
                'error' => ['code' => 'AI_PROVIDER_ERROR', 'message' => $e->getMessage()],
            ], 502);
        }

        return response()->json([
            'success' => true,
            'message' => "The {$provider} key works.",
            'result' => $result,
        ]);
    }

    /**
     * Read-only usage report for the current month: by plan and by customer.
     * Credits are the real ledger entries; tokens are the counter each customer config keeps.
     * Nothing here writes, and no quota is invented: an unlimited account reports null.
     */
    public function usage(): JsonResponse
    {
        $period = $this->credits->period();

        $ledger = AiCreditEntry::query()
            ->selectRaw("user_id, sum(case when kind in ('debit','refund') then -delta else 0 end) as credits_used, count(*) as entries")
            ->where('period', $period)
            ->groupBy('user_id')
            ->get()
            ->keyBy('user_id');

        $customers = User::role('Agency')->with('subscription')->orderBy('name')->get();

        $byCustomer = $customers->map(function (User $u) use ($ledger) {
            $entry = $ledger->get($u->id);
            $configs = AiConfig::where('scope', AiConfig::SCOPE_CUSTOMER)->where('user_id', $u->id)->get();
            $summary = $this->credits->summary($u);

            return [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'plan' => $u->subscription?->plan,
                'status' => $u->subscription?->status,
                'credits_used' => (int) ($entry->credits_used ?? 0),
                'credits_allowance' => $summary['allowance'],
                'credits_balance' => $summary['balance'],
                'unlimited' => $summary['unlimited'],
                'tokens_this_month' => (int) $configs->sum('current_month_tokens'),
                'providers' => $configs->pluck('provider')->unique()->values()->all(),
            ];
        })->values()->all();

        $byPlan = [];
        foreach ($byCustomer as $row) {
            $plan = $row['plan'] ?: 'none';
            $byPlan[$plan] ??= ['plan' => $plan, 'customers' => 0, 'credits_used' => 0, 'tokens_this_month' => 0];
            $byPlan[$plan]['customers']++;
            $byPlan[$plan]['credits_used'] += $row['credits_used'];
            $byPlan[$plan]['tokens_this_month'] += $row['tokens_this_month'];
        }

        return response()->json(['success' => true, 'data' => [
            'period' => $period,
            'resets_at' => $this->credits->resetsAt(),
            'by_plan' => array_values($byPlan),
            'by_customer' => $byCustomer,
            'totals' => [
                'customers' => count($byCustomer),
                'credits_used' => array_sum(array_column($byCustomer, 'credits_used')),
                'tokens_this_month' => array_sum(array_column($byCustomer, 'tokens_this_month')),
            ],
            'note' => 'Read-only. Credits are this month\'s ledger entries; tokens are the counter each customer AI config keeps. The platform assistant runs on the platform scope and never debits a customer.',
        ]]);
    }
}
