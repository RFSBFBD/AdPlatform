<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AdminInboxItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminInboxController extends Controller
{
    /**
     * Public landing-page feature suggestion. No account needed. The honeypot
     * field ("website") must stay empty; filled submissions are accepted
     * silently so bots learn nothing. Message content is never logged.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['nullable', 'string', 'max:100'],
            'email' => ['nullable', 'email', 'max:190'],
            'message' => ['required', 'string', 'min:10', 'max:2000'],
            'website' => ['nullable', 'string', 'max:190'],
        ]);

        if (! empty($validated['website'])) {
            return response()->json(['success' => true, 'message' => 'Thanks, your suggestion reached us.']);
        }

        AdminInboxItem::create([
            'type' => AdminInboxItem::TYPE_FEATURE_SUGGESTION,
            'name' => $validated['name'] ?? null,
            'email' => $validated['email'] ?? null,
            'message' => trim($validated['message']),
            'status' => AdminInboxItem::STATUS_NEW,
        ]);

        return response()->json(['success' => true, 'message' => 'Thanks, your suggestion reached us.'], 201);
    }

    /** Platform-owner inbox listing. */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['nullable', Rule::in([AdminInboxItem::STATUS_NEW, AdminInboxItem::STATUS_READ, AdminInboxItem::STATUS_ARCHIVED])],
            'type' => ['nullable', Rule::in([AdminInboxItem::TYPE_FEATURE_SUGGESTION, AdminInboxItem::TYPE_PASSWORD_RESET_REQUEST])],
        ]);

        $query = AdminInboxItem::query()->latest();
        if (! empty($validated['status'])) {
            $query->where('status', $validated['status']);
        }
        if (! empty($validated['type'])) {
            $query->where('type', $validated['type']);
        }

        $items = $query->limit(100)->get();

        return response()->json([
            'success' => true,
            'data' => $items,
            'new_count' => AdminInboxItem::where('status', AdminInboxItem::STATUS_NEW)->count(),
        ]);
    }

    /** Mark an inbox item read or archived. */
    public function update(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['required', Rule::in([AdminInboxItem::STATUS_READ, AdminInboxItem::STATUS_ARCHIVED])],
        ]);

        $item = AdminInboxItem::findOrFail($id);
        $item->update(['status' => $validated['status']]);

        return response()->json(['success' => true, 'data' => $item]);
    }
}
