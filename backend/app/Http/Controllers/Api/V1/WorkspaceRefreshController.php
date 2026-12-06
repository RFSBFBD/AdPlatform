<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Scopes\ClientWorkspaceScope;
use App\Services\Refresh\RefreshCoolingDownException;
use App\Services\Refresh\WorkspaceRefreshService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The client presses one button: their accounts are pulled now, and the OR decision is
 * computed on the numbers that came back. The workspace scope middleware already
 * answers 404 for another agency's client, so a refresh can never reach accounts that
 * do not belong to the selected workspace.
 */
class WorkspaceRefreshController extends Controller
{
    public function refresh(Request $request, WorkspaceRefreshService $service): JsonResponse
    {
        // The same assumptions the analytics page sends to the OR engine. Nothing is
        // defaulted here: a missing assumption makes the engine abstain, which is honest.
        $validated = $request->validate([
            'budget' => ['nullable', 'numeric', 'gt:0', 'max:999999999'],
            'curve_mode' => ['nullable', 'in:assumed,fitted'],
            'objective' => ['nullable', \Illuminate\Validation\Rule::in(\App\Services\OperationsResearch\ObjectiveEstimandPreflight::OBJECTIVES)],
            'outcome_basis' => ['nullable', \Illuminate\Validation\Rule::in(\App\Services\OperationsResearch\ObjectiveEstimandPreflight::BASES)],
            'budget_horizon' => ['nullable', 'in:daily,per_30_days'],
        ]);

        $options = array_filter($validated, fn ($value) => $value !== null);

        try {
            $data = $service->refresh($request->user(), ClientWorkspaceScope::current(), $options);
        } catch (RefreshCoolingDownException $e) {
            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'REFRESH_COOLDOWN',
                    'message' => sprintf(
                        'الحسابات دي اتسحبت قريب. استنى %d ثانية قبل ما تسحب تاني، عشان منضربش واجهات المنصات بطلبات متكررة.',
                        $e->retryAfterSeconds
                    ),
                    'retry_after_seconds' => $e->retryAfterSeconds,
                    'accounts' => $e->accounts,
                ],
            ], 429);
        }

        return response()->json([
            'success' => true,
            'message' => $data['summary']['succeeded'] > 0
                ? 'تم سحب البيانات وحساب قرار الميزانية على الأرقام الجديدة.'
                : 'السحب خلص، بس محتاج تراجع الحسابات اللي فشلت قبل ما تعتمد على الأرقام.',
            'data' => $data,
        ]);
    }
}
