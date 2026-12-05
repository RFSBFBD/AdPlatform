<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AgencySubscription;
use App\Models\AuditLog;
use App\Models\Plan;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** The owner's plan editor: add a plan, change its limits and copy, feature it, retire it. */
class PlatformPlanController extends Controller
{
    public function index(): JsonResponse
    {
        $plans = Plan::query()->orderBy('sort_order')->orderBy('id')->get();

        return response()->json(['success' => true, 'data' => $plans]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate($this->rules(null));
        $plan = Plan::create($this->payload($data));
        Plan::flush();

        AuditLog::log('platform.plan.created', $request->user()->id, 'User', (string) $request->user()->id, ['key' => $plan->key]);

        return response()->json(['success' => true, 'data' => $plan, 'message' => 'Plan created.'], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $plan = Plan::findOrFail($id);
        $data = $request->validate($this->rules($plan));

        $newKey = isset($data['key']) ? (string) $data['key'] : $plan->key;
        if ($newKey !== $plan->key) {
            $inUse = AgencySubscription::where('plan', $plan->key)->count();
            if ($inUse > 0) {
                return response()->json([
                    'success' => false,
                    'error' => [
                        'code' => 'PLAN_KEY_IN_USE',
                        'message' => "{$inUse} subscription(s) use this plan, so its key cannot change. Edit its label or limits instead.",
                    ],
                ], 422);
            }
        }

        $plan->fill($this->payload($data))->save();
        Plan::flush();

        AuditLog::log('platform.plan.updated', $request->user()->id, 'User', (string) $request->user()->id, ['key' => $plan->key]);

        return response()->json(['success' => true, 'data' => $plan, 'message' => 'Plan updated.']);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $plan = Plan::findOrFail($id);

        $inUse = AgencySubscription::where('plan', $plan->key)->count();
        if ($inUse > 0) {
            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'PLAN_IN_USE',
                    'message' => "{$inUse} subscription(s) use this plan. Switch it off instead of deleting it, so their records stay readable.",
                ],
            ], 422);
        }

        $key = $plan->key;
        $plan->delete();
        Plan::flush();

        AuditLog::log('platform.plan.deleted', $request->user()->id, 'User', (string) $request->user()->id, ['key' => $key]);

        return response()->json(['success' => true, 'message' => 'Plan deleted.']);
    }

    private function rules(?Plan $plan): array
    {
        return [
            'key' => [
                'required', 'string', 'max:32', 'regex:/^[a-z][a-z0-9_-]{1,31}$/',
                Rule::unique('plans', 'key')->ignore($plan?->id),
            ],
            'label_ar' => ['required', 'string', 'max:80'],
            'label_en' => ['required', 'string', 'max:80'],
            'price_egp' => ['nullable', 'numeric', 'min:0', 'max:1000000'],
            'workspaces' => ['nullable', 'integer', 'min:0', 'max:10000'],
            'seats' => ['nullable', 'integer', 'min:0', 'max:1000'],
            'platforms' => ['nullable', 'integer', 'min:0', 'max:50'],
            'ai_credits' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'max_ad_accounts' => ['nullable', 'integer', 'min:0', 'max:10000'],
            'features_ar' => ['nullable', 'array'],
            'features_ar.*' => ['string', 'max:190'],
            'features_en' => ['nullable', 'array'],
            'features_en.*' => ['string', 'max:190'],
            'is_featured' => ['boolean'],
            'is_active' => ['boolean'],
            'hide_powered_by' => ['boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:9999'],
        ];
    }

    private function payload(array $data): array
    {
        return [
            'key' => $data['key'],
            'label_ar' => $data['label_ar'],
            'label_en' => $data['label_en'],
            'price_egp' => $data['price_egp'] ?? null,
            'workspaces' => $data['workspaces'] ?? null,
            'seats' => $data['seats'] ?? null,
            'platforms' => $data['platforms'] ?? null,
            'ai_credits' => $data['ai_credits'] ?? null,
            'max_ad_accounts' => $data['max_ad_accounts'] ?? null,
            'features_ar' => array_values(array_filter((array) ($data['features_ar'] ?? []), fn ($v) => trim((string) $v) !== '')),
            'features_en' => array_values(array_filter((array) ($data['features_en'] ?? []), fn ($v) => trim((string) $v) !== '')),
            'is_featured' => (bool) ($data['is_featured'] ?? false),
            'is_active' => (bool) ($data['is_active'] ?? true),
            'hide_powered_by' => (bool) ($data['hide_powered_by'] ?? false),
            'sort_order' => (int) ($data['sort_order'] ?? 0),
        ];
    }
}
