<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * First-party, pseudonymous landing-page analytics, OFF unless PLATFORM_TRACKING_ENABLED is true.
 * The browser only sends after the visitor accepts. We store a random visitor id (pseudonymous: it
 * can single out one browser), an event name, a whitelisted page and element. No IP or user agent
 * is stored in this table. Events are deleted after the retention period, and a visitor can have
 * all their events deleted on withdrawal.
 */
class SiteTrackingController extends Controller
{
    public const PAGES = ['welcome'];
    public const TARGETS = ['signin_nav', 'signin_hero', 'signin_final', 'demo_hero', 'demo_final', 'lang_toggle'];

    /** Public: lets the site know whether to show the consent banner at all. */
    public function config(): JsonResponse
    {
        return response()->json(['success' => true, 'data' => [
            'tracking_enabled' => (bool) config('platform.tracking_enabled'),
            'retention_days' => (int) config('platform.tracking_retention_days'),
        ]]);
    }

    /** Public: withdrawal deletes every stored event for that visitor id. */
    public function forget(string $visitorId): JsonResponse
    {
        if (! preg_match('/^[A-Za-z0-9-]{8,40}$/', $visitorId)) {
            return response()->json(['success' => false], 422);
        }
        $n = DB::table('site_events')->where('visitor_id', $visitorId)->delete();

        return response()->json(['success' => true, 'deleted' => $n]);
    }

    public static function prune(): int
    {
        return DB::table('site_events')
            ->where('created_at', '<', now()->subDays((int) config('platform.tracking_retention_days')))
            ->delete();
    }

    /** Public ingest endpoint. */
    public function track(Request $request): JsonResponse
    {
        if (! config('platform.tracking_enabled')) {
            return response()->json(['success' => false, 'error' => ['code' => 'TRACKING_DISABLED']], 404);
        }
        $data = $request->validate([
            'events' => 'required|array|min:1|max:20',
            'events.*.visitor_id' => ['required', 'string', 'regex:/^[A-Za-z0-9-]{8,40}$/'],
            'events.*.event' => ['required', Rule::in(['page_view', 'scroll', 'click'])],
            'events.*.page' => ['required', Rule::in(self::PAGES)],
            'events.*.target' => ['nullable', Rule::in(self::TARGETS)],
            'events.*.depth' => ['nullable', Rule::in([25, 50, 75, 100])],
            'events.*.lang' => ['nullable', Rule::in(['en', 'ar'])],
        ]);

        $now = now();
        $rows = array_map(fn ($e) => [
            'visitor_id' => $e['visitor_id'],
            'event' => $e['event'],
            'page' => $e['page'],
            'target' => $e['event'] === 'click' ? ($e['target'] ?? null) : null,
            'depth' => $e['event'] === 'scroll' ? ($e['depth'] ?? null) : null,
            'lang' => $e['lang'] ?? null,
            'created_at' => $now,
        ], $data['events']);
        DB::table('site_events')->insert($rows);

        return response()->json(['success' => true], 202);
    }

    /** Owner-only summary behind the admin dashboard. */
    public function summary(Request $request): JsonResponse
    {
        self::prune();
        $days = min(365, max(1, $request->integer('days', 30)));
        $since = now()->subDays($days);
        $base = fn () => DB::table('site_events')->where('created_at', '>=', $since)->where('page', 'welcome');

        $visitors = (int) $base()->where('event', 'page_view')->distinct()->count('visitor_id');
        $views = (int) $base()->where('event', 'page_view')->count();

        // Deepest scroll per visitor -> how many reached each depth (where people stop).
        $maxDepth = $base()->where('event', 'scroll')->selectRaw('visitor_id, max(depth) as d')->groupBy('visitor_id')->pluck('d');
        $reach = [];
        foreach ([25, 50, 75, 100] as $d) {
            $reach[(string) $d] = $maxDepth->filter(fn ($x) => (int) $x >= $d)->count();
        }

        $clicks = $base()->where('event', 'click')->selectRaw('target, count(*) as c, count(distinct visitor_id) as v')
            ->groupBy('target')->get()->mapWithKeys(fn ($r) => [$r->target => ['clicks' => (int) $r->c, 'visitors' => (int) $r->v]])->all();

        $clickedSignin = (int) $base()->where('event', 'click')->whereIn('target', ['signin_nav', 'signin_hero', 'signin_final'])->distinct()->count('visitor_id');
        $clickedDemo = (int) $base()->where('event', 'click')->whereIn('target', ['demo_hero', 'demo_final'])->distinct()->count('visitor_id');

        // Accounts that finished signing up in the window (Agency role), whatever path they took.
        $signedUp = (int) \App\Models\User::where('created_at', '>=', $since)
            ->role('Agency')
            ->count();

        return response()->json(['success' => true, 'data' => [
            'days' => $days,
            'tracking_enabled' => (bool) config('platform.tracking_enabled'),
            'retention_days' => (int) config('platform.tracking_retention_days'),
            'visitors' => $visitors,
            'page_views' => $views,
            'funnel' => [
                ['step' => 'Visited the page', 'visitors' => $visitors],
                ['step' => 'Scrolled to 50%', 'visitors' => $reach['50']],
                ['step' => 'Scrolled to the end', 'visitors' => $reach['100']],
                ['step' => 'Clicked Sign in', 'visitors' => $clickedSignin],
                ['step' => 'Clicked Request demo', 'visitors' => $clickedDemo],
                ['step' => 'Signed up', 'visitors' => $signedUp],
            ],
            'scroll_reach' => $reach,
            'clicks' => $clicks,
            'note' => 'Counts only visitors who accepted tracking (pseudonymous browser ids). Visitors who declined or withdrew are not counted.',
        ]]);
    }
}
