<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\SocialPublishException;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\SocialAccount;
use App\Models\SocialPost;
use App\Models\SocialPostTarget;
use App\Services\Social\SocialConnectorManager;
use App\Services\Social\SocialPublishingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Organic social publishing for one agency: which providers exist, which accounts are connected,
 * and the posts going to them. Reads are tenant-scoped; writes need manage-accounts.
 *
 * Nothing here publishes on its own. A post goes out through SocialPublishingService, which
 * refuses an unapproved post unless autopublish was switched on deliberately.
 */
class SocialController extends Controller
{
    public function __construct(
        private readonly SocialConnectorManager $connectors,
        private readonly SocialPublishingService $publisher,
    ) {}

    /** The provider catalogue with what each one can actually do. */
    public function connectors(Request $request): JsonResponse
    {
        $tenant = $request->user()->tenantId();
        $connected = SocialAccount::where('user_id', $tenant)->get()->groupBy('provider');

        $providers = [];
        foreach ((array) config('social.providers', []) as $key => $meta) {
            $connector = $this->connectors->connector($key);
            $accounts = $connected->get($key, collect());
            $providers[] = [
                'key' => $key,
                'label' => $meta['label'] ?? $key,
                'capabilities' => $connector->capabilities(),
                'docs' => $meta['docs'] ?? null,
                'required_credentials' => $meta['required_credentials'] ?? ['access_token'],
                'connected_accounts' => $accounts->count(),
                'configured' => $accounts->contains(fn (SocialAccount $a) => $connector->isConfigured($a)),
            ];
        }

        return response()->json([
            'success' => true,
            'data' => [
                'providers' => $providers,
                'autopublish_enabled' => (bool) config('social.allow_autopublish'),
                'connectors_verified' => (bool) config('social.allow_unverified_connectors'),
            ],
        ]);
    }

    public function accounts(Request $request): JsonResponse
    {
        $accounts = SocialAccount::where('user_id', $request->user()->tenantId())
            ->orderBy('provider')
            ->get()
            ->map(fn (SocialAccount $a) => $this->presentAccount($a))
            ->values();

        return response()->json(['success' => true, 'data' => ['accounts' => $accounts]]);
    }

    public function storeAccount(Request $request): JsonResponse
    {
        $data = $request->validate([
            'provider' => ['required', 'string', Rule::in($this->connectors->providers())],
            'provider_account_id' => ['required', 'string', 'max:191'],
            'name' => ['required', 'string', 'max:191'],
            'handle' => ['nullable', 'string', 'max:191'],
            'access_token' => ['required', 'string'],
            'refresh_token' => ['nullable', 'string'],
            'token_expires_at' => ['nullable', 'date'],
            'ai_comment_mode' => ['nullable', Rule::in(SocialAccount::AI_COMMENT_MODES)],
            'account_type' => ['nullable', Rule::in(SocialAccount::ACCOUNT_TYPES)],
        ]);

        $account = SocialAccount::updateOrCreate(
            [
                'user_id' => $request->user()->tenantId(),
                'provider' => $data['provider'],
                'provider_account_id' => $data['provider_account_id'],
            ],
            [
                'account_type' => $data['account_type'] ?? null,
                'name' => $data['name'],
                'handle' => $data['handle'] ?? null,
                'access_token' => $data['access_token'],
                'refresh_token' => $data['refresh_token'] ?? null,
                'token_expires_at' => $data['token_expires_at'] ?? null,
                'capabilities' => $this->connectors->connector($data['provider'])->capabilities(),
                'status' => SocialAccount::STATUS_CONNECTED,
                'ai_comment_mode' => $data['ai_comment_mode'] ?? SocialAccount::AI_COMMENTS_OFF,
            ]
        );

        AuditLog::log('social.account_connected', $request->user()->id, 'social_account', (string) $account->id, [
            'provider' => $account->provider,
        ]);

        return response()->json(['success' => true, 'data' => $this->presentAccount($account)], 201);
    }

    public function destroyAccount(Request $request, int $id): JsonResponse
    {
        $account = SocialAccount::where('user_id', $request->user()->tenantId())->findOrFail($id);
        $account->delete();

        AuditLog::log('social.account_removed', $request->user()->id, 'social_account', (string) $id, [
            'provider' => $account->provider,
        ]);

        return response()->json(['success' => true, 'data' => ['deleted' => true]]);
    }

    public function posts(Request $request): JsonResponse
    {
        $query = SocialPost::with(['targets'])
            ->where('user_id', $request->user()->tenantId());

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        if ($request->filled('client_id')) {
            $query->where('client_id', (int) $request->input('client_id'));
        }

        $posts = $query->latest()->limit(100)->get()->map(fn (SocialPost $p) => $this->presentPost($p))->values();

        return response()->json(['success' => true, 'data' => ['posts' => $posts]]);
    }

    public function storePost(Request $request): JsonResponse
    {
        $data = $this->validatePost($request);
        $tenant = $request->user()->tenantId();

        $post = SocialPost::create([
            'user_id' => $tenant,
            'client_id' => $data['client_id'] ?? null,
            'created_by' => $request->user()->id,
            'title' => $data['title'],
            'body' => $data['body'],
            'media' => $data['media'] ?? null,
            'ai_mode' => $data['ai_mode'] ?? SocialPost::AI_SUGGEST,
            'status' => SocialPost::STATUS_DRAFT,
            'scheduled_at' => $data['scheduled_at'] ?? null,
        ]);

        $this->syncTargets($post, $data['accounts'] ?? [], $tenant);

        AuditLog::log('social.post_created', $request->user()->id, 'social_post', (string) $post->id, [
            'targets' => $post->targets()->count(),
        ]);

        return response()->json(['success' => true, 'data' => $this->presentPost($post->fresh(['targets']))], 201);
    }

    public function showPost(Request $request, int $id): JsonResponse
    {
        $post = $this->findPost($request, $id);

        return response()->json(['success' => true, 'data' => $this->presentPost($post, true)]);
    }

    public function updatePost(Request $request, int $id): JsonResponse
    {
        $post = $this->findPost($request, $id);

        if (in_array($post->status, [SocialPost::STATUS_PUBLISHED, SocialPost::STATUS_PUBLISHING], true)) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'post_locked', 'message' => 'A published or in-flight post cannot be edited.'],
            ], 409);
        }

        $data = $this->validatePost($request, updating: true);

        $post->fill(array_filter([
            'title' => $data['title'] ?? null,
            'body' => $data['body'] ?? null,
            'media' => $data['media'] ?? null,
            'ai_mode' => $data['ai_mode'] ?? null,
            'scheduled_at' => $data['scheduled_at'] ?? null,
            'client_id' => $data['client_id'] ?? null,
        ], fn ($v) => $v !== null));

        // Editing an approved post sends it back for approval: the approved text is not the text anymore.
        if ($post->isDirty('body') || $post->isDirty('media')) {
            $post->forceFill([
                'status' => SocialPost::STATUS_DRAFT,
                'approved_at' => null,
                'approved_by' => null,
            ]);
        }

        $post->save();

        if (array_key_exists('accounts', $data)) {
            $this->syncTargets($post, $data['accounts'], $post->user_id);
        }

        return response()->json(['success' => true, 'data' => $this->presentPost($post->fresh(['targets']))]);
    }

    public function approvePost(Request $request, int $id): JsonResponse
    {
        $post = $this->findPost($request, $id);

        try {
            $post = $this->publisher->approve($post, $request->user());
        } catch (SocialPublishException $e) {
            return $this->refusal($e);
        }

        return response()->json(['success' => true, 'data' => $this->presentPost($post, true)]);
    }

    public function publishPost(Request $request, int $id): JsonResponse
    {
        $post = $this->findPost($request, $id);

        try {
            $post = $this->publisher->publish($post, $request->user());
        } catch (SocialPublishException $e) {
            return $this->refusal($e);
        }

        AuditLog::log('social.post_published', $request->user()->id, 'social_post', (string) $post->id, [
            'status' => $post->status,
        ]);

        return response()->json(['success' => true, 'data' => $this->presentPost($post, true)]);
    }

    private function findPost(Request $request, int $id): SocialPost
    {
        return SocialPost::with(['targets', 'events'])
            ->where('user_id', $request->user()->tenantId())
            ->findOrFail($id);
    }

    private function validatePost(Request $request, bool $updating = false): array
    {
        $required = $updating ? 'sometimes' : 'required';

        return $request->validate([
            'title' => [$required, 'string', 'max:200'],
            'body' => [$required, 'string', 'max:5000'],
            'client_id' => ['nullable', 'integer'],
            'media' => ['nullable', 'array'],
            'media.*.url' => ['required_with:media', 'url'],
            'ai_mode' => ['nullable', Rule::in([SocialPost::AI_SUGGEST, SocialPost::AI_AUTOPUBLISH])],
            'scheduled_at' => ['nullable', 'date'],
            'accounts' => ['nullable', 'array'],
            'accounts.*' => ['integer'],
        ]);
    }

    /** Replace the post's targets with the given account ids, all belonging to the same tenant. */
    private function syncTargets(SocialPost $post, array $accountIds, int $tenant): void
    {
        if ($accountIds === []) {
            return;
        }

        $accounts = SocialAccount::where('user_id', $tenant)->whereIn('id', $accountIds)->get();
        abort_if($accounts->count() !== count(array_unique($accountIds)), 422, 'One of the chosen accounts does not belong to this workspace.');

        foreach ($accounts as $account) {
            SocialPostTarget::firstOrCreate(
                ['post_id' => $post->id, 'social_account_id' => $account->id],
                ['provider' => $account->provider, 'status' => SocialPostTarget::STATUS_PENDING]
            );
        }
    }

    private function refusal(SocialPublishException $e): JsonResponse
    {
        $status = match ($e->reason) {
            'approval_required', 'autopublish_disabled', 'no_targets', 'body_too_long', 'media_required' => 422,
            'already_published', 'already_publishing' => 409,
            default => 400,
        };

        return response()->json([
            'success' => false,
            'error' => ['code' => $e->reason, 'message' => $e->getMessage()],
        ], $status);
    }

    /** Who answers the comments on this organic account. The owner decides; the default is off. */
    public function updateAiComments(Request $request, int $id): JsonResponse
    {
        $account = SocialAccount::where('user_id', $request->user()->tenantId())->findOrFail($id);

        $data = $request->validate([
            'mode' => ['required', Rule::in(SocialAccount::AI_COMMENT_MODES)],
        ]);

        $before = $account->ai_comment_mode;
        $account->forceFill(['ai_comment_mode' => $data['mode']])->save();

        AuditLog::log('social.ai_comments_changed', $request->user()->id, 'social_account', (string) $account->id, [
            'from' => $before,
            'to' => $data['mode'],
        ]);

        return response()->json(['success' => true, 'data' => $this->presentAccount($account->fresh())]);
    }

    private function presentAccount(SocialAccount $account): array
    {
        return [
            'id' => $account->id,
            'provider' => $account->provider,
            'account_type' => $account->account_type,
            'provider_account_id' => $account->provider_account_id,
            'name' => $account->name,
            'handle' => $account->handle,
            'status' => $account->status,
            'channel' => 'organic',
            'ai_comment_mode' => $account->ai_comment_mode ?? SocialAccount::AI_COMMENTS_OFF,
            'token_expires_at' => $account->token_expires_at?->toIso8601String(),
            'connected_at' => $account->created_at?->toIso8601String(),
        ];
    }

    private function presentPost(SocialPost $post, bool $withEvents = false): array
    {
        $out = [
            'id' => $post->id,
            'client_id' => $post->client_id,
            'title' => $post->title,
            'body' => $post->body,
            'media' => $post->media,
            'status' => $post->status,
            'ai_mode' => $post->ai_mode,
            'ai_suggestion' => $post->ai_suggestion,
            'scheduled_at' => $post->scheduled_at?->toIso8601String(),
            'approved_at' => $post->approved_at?->toIso8601String(),
            'published_at' => $post->published_at?->toIso8601String(),
            'targets' => $post->targets->map(fn (SocialPostTarget $t) => [
                'id' => $t->id,
                'provider' => $t->provider,
                'social_account_id' => $t->social_account_id,
                'status' => $t->status,
                'provider_post_id' => $t->provider_post_id,
                'url' => $t->url,
                'error' => $t->error,
                'published_at' => $t->published_at?->toIso8601String(),
            ])->values(),
        ];

        if ($withEvents) {
            $out['events'] = $post->events->map(fn ($e) => [
                'event' => $e->event,
                'detail' => $e->detail,
                'actor' => $e->actor,
                'at' => $e->created_at?->toIso8601String(),
            ])->values();
        }

        return $out;
    }
}
