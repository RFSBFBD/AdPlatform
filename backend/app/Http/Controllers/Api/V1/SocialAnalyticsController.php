<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\SocialAccount;
use App\Models\SocialComment;
use App\Models\SocialPost;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Numbers for the organic path only: what was written, what went out, and what came back as comments.
 * Paid ads have their own reporting; mixing the two here would blur the two paths the product keeps apart.
 */
class SocialAnalyticsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate(['days' => ['nullable', 'integer', 'in:7,30,90']]);
        $days = (int) ($data['days'] ?? 30);
        $tenant = $request->user()->tenantId();
        $from = Carbon::now()->subDays($days - 1)->startOfDay();

        $posts = SocialPost::where('user_id', $tenant)->where('created_at', '>=', $from);
        $comments = SocialComment::where('user_id', $tenant)->where('created_at', '>=', $from);

        $postsByDay = (clone $posts)->selectRaw('date(created_at) as d, count(*) as c')->groupBy('d')->pluck('c', 'd');
        $commentsByDay = (clone $comments)->selectRaw('date(created_at) as d, count(*) as c')->groupBy('d')->pluck('c', 'd');

        $daily = [];
        for ($i = 0; $i < $days; $i++) {
            $day = $from->copy()->addDays($i)->toDateString();
            $daily[] = ['date' => $day, 'posts' => (int) ($postsByDay[$day] ?? 0), 'comments' => (int) ($commentsByDay[$day] ?? 0)];
        }

        $byProvider = SocialAccount::where('user_id', $tenant)
            ->select('provider', DB::raw('count(*) as accounts'))
            ->groupBy('provider')
            ->orderByDesc('accounts')
            ->get()
            ->map(function ($row) use ($tenant, $from) {
                $accountIds = SocialAccount::where('user_id', $tenant)->where('provider', $row->provider)->pluck('id');

                return [
                    'provider' => $row->provider,
                    'accounts' => (int) $row->accounts,
                    'posts' => SocialPost::where('user_id', $tenant)->where('created_at', '>=', $from)
                        ->whereHas('targets', fn ($q) => $q->whereIn('social_account_id', $accountIds))->count(),
                    'comments' => SocialComment::where('user_id', $tenant)->where('provider', $row->provider)
                        ->where('created_at', '>=', $from)->count(),
                ];
            })->values();

        return response()->json([
            'success' => true,
            'data' => [
                'range_days' => $days,
                'totals' => [
                    'posts' => (clone $posts)->count(),
                    'published' => (clone $posts)->where('status', SocialPost::STATUS_PUBLISHED)->count(),
                    'scheduled' => (clone $posts)->where('status', SocialPost::STATUS_SCHEDULED)->count(),
                    'drafts' => (clone $posts)->where('status', SocialPost::STATUS_DRAFT)->count(),
                    'comments' => (clone $comments)->count(),
                    'comments_open' => (clone $comments)->where('status', SocialComment::STATUS_RECEIVED)->count(),
                    'comments_answered' => (clone $comments)->where('status', SocialComment::STATUS_ANSWERED)->count(),
                    'accounts' => SocialAccount::where('user_id', $tenant)->count(),
                ],
                'by_provider' => $byProvider,
                'daily' => $daily,
            ],
        ]);
    }
}
