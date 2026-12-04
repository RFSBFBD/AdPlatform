<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AgencyBranding;
use App\Services\Billing\PlanLimits;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The agency's own name, logo link and colour shown on client-facing pages. */
class AgencyBrandingController extends Controller
{
    private function shape(?AgencyBranding $b, Request $r): array
    {
        $owner = $r->user()->tenant();

        return ['display_name' => $b?->display_name, 'logo_url' => $b?->logo_url, 'brand_color' => $b?->brand_color,
            'show_powered_by' => AgencyBranding::effectiveShow($owner->id, $b),
            'can_hide_powered_by' => app(PlanLimits::class)->canHidePoweredBy($owner)];
    }

    public function show(Request $r): JsonResponse
    {
        return response()->json(['success' => true, 'data' => $this->shape(AgencyBranding::where('user_id', $r->user()->tenantId())->first(), $r)]);
    }

    public function save(Request $r): JsonResponse
    {
        $v = $r->validate([
            'display_name' => ['nullable', 'string', 'max:80'],
            'logo_url' => ['nullable', 'url', 'max:500', 'starts_with:https://'],
            'brand_color' => ['nullable', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'show_powered_by' => ['nullable', 'boolean'],
        ]);
        $b = AgencyBranding::updateOrCreate(['user_id' => $r->user()->tenantId()], [
            'display_name' => isset($v['display_name']) ? trim(strip_tags($v['display_name'])) ?: null : null,
            'logo_url' => $v['logo_url'] ?? null,
            'brand_color' => $v['brand_color'] ?? null,
            'show_powered_by' => app(PlanLimits::class)->canHidePoweredBy($r->user()->tenant()) ? ($v['show_powered_by'] ?? true) : true,
        ]);

        return response()->json(['success' => true, 'data' => $this->shape($b, $r)]);
    }
}
