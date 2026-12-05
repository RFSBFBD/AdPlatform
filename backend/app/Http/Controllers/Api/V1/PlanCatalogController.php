<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\DiscountCode;
use App\Models\Plan;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The public plan catalogue: what the landing page and the /plans page render,
 * and what a discount code is worth on a given plan.
 */
class PlanCatalogController extends Controller
{
    public function index(): JsonResponse
    {
        $annualMonths = (int) config('platform.annual_months', 10);
        $plans = [];

        foreach (Plan::catalog() as $key => $row) {
            if ($key === 'trial' || ! ($row['is_active'] ?? true)) {
                continue;
            }
            $price = $row['price_egp'] ?? null;
            $plans[] = [
                'key' => $key,
                'label_ar' => $row['label_ar'] ?? $key,
                'label_en' => $row['label_en'] ?? $key,
                'price_egp' => $price,
                'yearly_price_egp' => $price === null ? null : round(((float) $price) * $annualMonths, 2),
                'workspaces' => $row['workspaces'] ?? null,
                'seats' => $row['seats'] ?? null,
                'platforms' => $row['platforms'] ?? null,
                'ai_credits' => $row['ai_credits'] ?? null,
                'max_ad_accounts' => $row['max_ad_accounts'] ?? null,
                'features_ar' => array_values((array) ($row['features_ar'] ?? [])),
                'features_en' => array_values((array) ($row['features_en'] ?? [])),
                'is_featured' => (bool) ($row['is_featured'] ?? false),
            ];
        }

        return response()->json([
            'success' => true,
            'data' => [
                'plans' => $plans,
                'annual_months' => $annualMonths,
                'extra_workspace_price_egp' => (int) config('platform.extra_workspace_price_egp', 0),
                'currency' => 'EGP',
            ],
        ]);
    }

    /** Checks a code against a plan and returns the price after the discount. Never fails on an unknown code. */
    public function discount(Request $request, string $code): JsonResponse
    {
        $planKey = (string) $request->query('plan', '');
        $plan = $planKey !== '' ? (Plan::catalog()[$planKey] ?? null) : null;
        $price = $plan['price_egp'] ?? null;

        $row = DiscountCode::where('code', DiscountCode::normalize($code))->first();
        if (! $row) {
            return response()->json(['success' => true, 'data' => [
                'valid' => false, 'percent' => null, 'reason' => 'This discount code does not exist.',
                'price_egp' => $price, 'final_price_egp' => $price,
            ]]);
        }

        $reason = $row->rejectionReason();
        if ($reason !== null) {
            return response()->json(['success' => true, 'data' => [
                'valid' => false, 'percent' => null, 'reason' => $reason,
                'price_egp' => $price, 'final_price_egp' => $price,
            ]]);
        }

        return response()->json(['success' => true, 'data' => [
            'valid' => true,
            'code' => $row->code,
            'percent' => $row->percent,
            'reason' => null,
            'price_egp' => $price,
            'final_price_egp' => $row->applyTo($price === null ? null : (float) $price),
        ]]);
    }
}
