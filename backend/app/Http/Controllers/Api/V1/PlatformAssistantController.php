<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AssistantConversation;
use App\Models\AssistantMessage;
use App\Models\AuditLog;
use App\Services\Assistant\AssistantBadReplyException;
use App\Services\Assistant\AssistantEngine;
use App\Services\Assistant\AssistantGatewayResolver;
use App\Services\Assistant\AssistantNotConfiguredException;
use App\Services\Assistant\AssistantProviderException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The owner's assistant inside the admin console. Every route here sits behind
 * the platform.admin middleware, so an agency account gets the same 404 as a
 * route that does not exist. Conversations are read through user_id: another
 * owner's conversation id is a 404, never a 403 that confirms it exists.
 */
class PlatformAssistantController extends Controller
{
    public function __construct(
        private readonly AssistantEngine $engine,
        private readonly AssistantGatewayResolver $resolver,
    ) {
    }

    public function status(Request $request): JsonResponse
    {
        $config = $this->resolver->describe($request->user());

        return response()->json(['success' => true, 'data' => [
            'configured' => $config['configured'],
            'provider' => $config['provider'],
            'model' => $config['model'],
            'source' => $config['source'],
        ]]);
    }

    public function index(Request $request): JsonResponse
    {
        // An empty conversation is a row the owner never used: it is not worth a slot
        // in the list, so only conversations with at least one message come back.
        $conversations = AssistantConversation::where('user_id', $request->user()->id)
            ->whereHas('messages')
            ->withCount('messages')
            ->with(['messages' => fn ($q) => $q->orderByDesc('id')->limit(1)])
            ->orderByDesc('updated_at')
            ->limit(40)
            ->get();

        return response()->json(['success' => true, 'data' => $conversations->map(fn (AssistantConversation $c) => [
            'id' => $c->id,
            'title' => $c->title ?: 'محادثة جديدة',
            'message_count' => $c->messages_count,
            'preview' => mb_substr((string) ($c->messages->first()?->content ?? ''), 0, 120),
            'updated_at' => $c->updated_at?->toIso8601String(),
        ])->all()]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate(['title' => 'nullable|string|max:120']);

        $conversation = AssistantConversation::create([
            'user_id' => $request->user()->id,
            'title' => $data['title'] ?? null,
        ]);

        return response()->json(['success' => true, 'data' => [
            'id' => $conversation->id,
            'title' => $conversation->title ?: 'محادثة جديدة',
            'messages' => [],
        ]], 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $conversation = AssistantConversation::ownedBy($request->user()->id, $id);

        return response()->json(['success' => true, 'data' => [
            'id' => $conversation->id,
            'title' => $conversation->title ?: 'محادثة جديدة',
            'created_at' => $conversation->created_at?->toIso8601String(),
            'updated_at' => $conversation->updated_at?->toIso8601String(),
            'messages' => $conversation->messages()->get()->map(fn (AssistantMessage $m) => [
                'id' => $m->id,
                'role' => $m->role,
                'content' => $m->content,
                'tools' => $m->tools ?? [],
                'created_at' => $m->created_at?->toIso8601String(),
            ])->all(),
        ]]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $conversation = AssistantConversation::ownedBy($request->user()->id, $id);
        $conversation->delete();

        return response()->json(['success' => true]);
    }

    public function message(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'message' => 'required|string|max:' . (int) config('assistant.max_message_chars', 2000),
        ]);

        $conversation = AssistantConversation::ownedBy($request->user()->id, $id);

        try {
            $result = $this->engine->reply($request->user(), $conversation, trim($data['message']));
        } catch (AssistantNotConfiguredException $e) {
            return response()->json(['success' => false, 'error' => [
                'code' => 'AI_NOT_CONFIGURED',
                'message' => $e->getMessage(),
            ]], 422);
        } catch (AssistantProviderException $e) {
            return response()->json(['success' => false, 'error' => [
                'code' => 'AI_PROVIDER_ERROR',
                'message' => $e->getMessage(),
            ]], 502);
        } catch (AssistantBadReplyException $e) {
            return response()->json(['success' => false, 'error' => [
                'code' => 'AI_BAD_REPLY',
                'message' => $e->getMessage(),
            ]], 502);
        }

        AuditLog::log('platform.assistant_chat', $request->user()->id, 'User', (string) $request->user()->id, [
            'conversation_id' => $conversation->id,
            'tools' => $result['tools'],
        ]);

        return response()->json(['success' => true, 'data' => [
            'conversation_id' => $conversation->id,
            'title' => $conversation->title ?: 'محادثة جديدة',
            'message' => [
                'id' => $result['message']->id,
                'role' => 'assistant',
                'content' => $result['message']->content,
                'tools' => $result['tools'],
                'created_at' => $result['message']->created_at?->toIso8601String(),
            ],
            'provider' => $result['provider'],
            'model' => $result['model'],
        ]]);
    }
}
