<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\DiscountCode;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** The owner's discount codes: percentage, expiry, usage cap, on or off. */
class PlatformDiscountController extends Controller
{
    public function index(): JsonResponse
    {
        $rows = DiscountCode::query()->orderByDesc('id')->get();

        return response()->json(['success' => true, 'data' => $rows]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate($this->rules(null));
        $row = DiscountCode::create($this->payload($data));

        AuditLog::log('platform.discount.created', $request->user()->id, 'User', (string) $request->user()->id, ['code' => $row->code]);

        return response()->json(['success' => true, 'data' => $row, 'message' => 'Discount code created.'], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $row = DiscountCode::findOrFail($id);
        $data = $request->validate($this->rules($row));
        $row->fill($this->payload($data))->save();

        AuditLog::log('platform.discount.updated', $request->user()->id, 'User', (string) $request->user()->id, ['code' => $row->code]);

        return response()->json(['success' => true, 'data' => $row, 'message' => 'Discount code updated.']);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $row = DiscountCode::findOrFail($id);
        $code = $row->code;
        $row->delete();

        AuditLog::log('platform.discount.deleted', $request->user()->id, 'User', (string) $request->user()->id, ['code' => $code]);

        return response()->json(['success' => true, 'message' => 'Discount code deleted.']);
    }

    private function rules(?DiscountCode $row): array
    {
        return [
            'code' => ['required', 'string', 'max:40', Rule::unique('discount_codes', 'code')->ignore($row?->id)],
            'percent' => ['required', 'integer', 'min:1', 'max:100'],
            'is_active' => ['boolean'],
            'expires_at' => ['nullable', 'date'],
            'max_uses' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'note' => ['nullable', 'string', 'max:190'],
        ];
    }

    private function payload(array $data): array
    {
        return [
            'code' => DiscountCode::normalize((string) $data['code']),
            'percent' => (int) $data['percent'],
            'is_active' => (bool) ($data['is_active'] ?? true),
            'expires_at' => $data['expires_at'] ?? null,
            'max_uses' => $data['max_uses'] ?? null,
            'note' => $data['note'] ?? null,
        ];
    }
}
