<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\SocialComment;
use App\Services\Social\SocialCommentReplyService;
use App\Services\Social\SocialCommentSender;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Two ends of the same thing: a provider tells us a comment exists, and a person reads it in the inbox.
 *
 * The webhook is public, so it is refused outright unless a secret is configured for that provider and
 * the caller presents it. An unknown account is acknowledged and dropped: a public endpoint must not
 * become a way to learn which accounts exist.
 */
class SocialCommentController extends Controller
{
    public function webhook(Request $request, string $provider): JsonResponse
    {
        $secret = (string) config("social.webhook_secrets.{$provider}", '');

        if ($secret === '') {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'webhook_not_configured', 'message' => 'This provider has no webhook secret configured.'],
            ], 503);
        }

        if (! hash_equals($secret, (string) $request->header('X-Social-Secret'))) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'webhook_forbidden', 'message' => 'Signature mismatch.'],
            ], 403);
        }

        $data = $request->validate([
            'account' => ['required', 'string', 'max:191'],
            'id' => ['required', 'string', 'max:191'],
            'author' => ['nullable', 'string', 'max:191'],
            'handle' => ['nullable', 'string', 'max:191'],
            'body' => ['nullable', 'string', 'max:5000'],
            'posted_at' => ['nullable', 'date'],
            'parent_id' => ['nullable', 'string', 'max:191'],
        ]);

        $account = \App\Models\SocialAccount::where('provider', $provider)
            ->where('provider_account_id', $data['account'])
            ->first();

        if ($account === null) {
            return response()->json(['success' => true, 'data' => ['ignored' => true]], 202);
        }

        $comment = SocialComment::firstOrCreate(
            ['social_account_id' => $account->id, 'provider_comment_id' => $data['id']],
            [
                'user_id' => $account->user_id,
                'provider' => $provider,
                'parent_provider_comment_id' => $data['parent_id'] ?? null,
                'author_name' => $data['author'] ?? null,
                'author_handle' => $data['handle'] ?? null,
                'body' => $data['body'] ?? null,
                'posted_at' => $data['posted_at'] ?? now(),
                'status' => SocialComment::STATUS_RECEIVED,
            ]
        );

        return response()->json([
            'success' => true,
            'data' => ['id' => $comment->id, 'duplicate' => ! $comment->wasRecentlyCreated],
        ], $comment->wasRecentlyCreated ? 201 : 200);
    }

    /** The inbox: what arrived on this workspace's organic accounts, newest first. */
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'status' => ['nullable', 'in:received,answered,ignored'],
            'account' => ['nullable', 'integer'],
        ]);

        $comments = SocialComment::where('user_id', $request->user()->tenantId())
            ->when($data['status'] ?? null, fn ($q, $s) => $q->where('status', $s))
            ->when($data['account'] ?? null, fn ($q, $a) => $q->where('social_account_id', $a))
            ->orderByDesc('posted_at')
            ->orderByDesc('id')
            ->limit(100)
            ->get()
            ->map(fn (SocialComment $c) => [
                'id' => $c->id,
                'account_id' => $c->social_account_id,
                'provider' => $c->provider,
                'author' => $c->author_name,
                'handle' => $c->author_handle,
                'body' => $c->body,
                'posted_at' => $c->posted_at?->toIso8601String(),
                'status' => $c->status,
                'answer_by' => $c->answer_by,
                'ai_draft' => $c->ai_draft,
                'reply_body' => $c->reply_body,
            ])
            ->values();

        return response()->json(['success' => true, 'data' => ['comments' => $comments]]);
    }

    /**
     * Who answers this comment. The owner decides per comment, because a page owner may want to answer
     * one himself and let the AI take the next.
     */
    public function decide(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'answer_by' => ['required', 'in:owner,ai'],
        ]);

        $comment = SocialComment::where('user_id', $request->user()->tenantId())->find($id);

        if ($comment === null) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'comment_not_found', 'message' => 'This comment does not exist in your workspace.'],
            ], 404);
        }

        $comment->update(['answer_by' => $data['answer_by']]);

        return response()->json(['success' => true, 'data' => ['id' => $comment->id, 'answer_by' => $comment->answer_by]]);
    }

    /**
     * Draft a reply with the AI and hand it back for review. This never sends: the owner reads the text,
     * edits it if he wants, and saving keeps it as a draft on the comment.
     */
    public function draftReply(Request $request, int $id, SocialCommentReplyService $replies): JsonResponse
    {
        $comment = SocialComment::where('user_id', $request->user()->tenantId())->find($id);

        if ($comment === null) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'comment_not_found', 'message' => 'This comment does not exist in your workspace.'],
            ], 404);
        }

        $draft = $replies->draft($request->user(), $comment);

        if ($draft === null) {
            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'ai_not_configured',
                    'message' => 'No working AI key is configured, so no reply was drafted. Nothing was invented in its place.',
                ],
            ], 422);
        }

        $comment->update(['ai_draft' => $draft['draft']]);

        return response()->json(['success' => true, 'data' => ['id' => $comment->id, 'draft' => $draft['draft'], 'sent' => false]]);
    }

    /** Save the reply text the owner settled on. Still a draft: sending to the platform is a separate step. */
    public function saveReply(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['reply_body' => ['required', 'string', 'max:5000']]);

        $comment = SocialComment::where('user_id', $request->user()->tenantId())->find($id);

        if ($comment === null) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'comment_not_found', 'message' => 'This comment does not exist in your workspace.'],
            ], 404);
        }

        $comment->update(['reply_body' => $data['reply_body']]);

        return response()->json([
            'success' => true,
            'data' => ['id' => $comment->id, 'reply_body' => $comment->reply_body, 'sent' => false],
        ]);
    }

    /**
     * Send the saved reply to the provider. Refused unless the deployment switch for sending replies is
     * on, and refused when there is no reply text to send. The provider's answer is stored on the comment.
     */
    public function sendReply(Request $request, int $id, SocialCommentSender $sender): JsonResponse
    {
        $comment = SocialComment::where('user_id', $request->user()->tenantId())->find($id);

        if ($comment === null) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'comment_not_found', 'message' => 'This comment does not exist in your workspace.'],
            ], 404);
        }

        try {
            $result = $sender->send($comment);
        } catch (\App\Exceptions\SocialNotConfiguredException | \App\Exceptions\SocialPublishException $e) {
            return response()->json([
                'success' => false,
                'error' => ['code' => 'provider_refused', 'message' => $e->getMessage()],
            ], 502);
        } catch (\RuntimeException $e) {
            $reason = $e->getMessage();

            [$status, $code, $message] = match ($reason) {
                'sending_disabled' => [409, 'sending_disabled', 'Sending replies is turned off for this deployment, so the reply stays a draft.'],
                'no_reply_text' => [422, 'no_reply_text', 'There is no reply text to send.'],
                'provider_cannot_reply' => [422, 'provider_cannot_reply', 'This provider cannot answer comments through the API.'],
                default => [422, 'reply_not_sendable', 'The reply could not be sent.'],
            };

            return response()->json(['success' => false, 'error' => ['code' => $code, 'message' => $message]], $status);

        }

        return response()->json([
            'success' => true,
            'data' => [
                'id' => $comment->id,
                'sent' => true,
                'provider_comment_id' => $result['provider_comment_id'],
                'url' => $result['url'],
            ],
        ]);
    }
}
