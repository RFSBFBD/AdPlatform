<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\SocialPost;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/**
 * The media attached to a social post: stored here, served from here, and listed on the post so a
 * person can look at it before approving. Uploads are tenant-scoped like every other read/write,
 * and a post that has already gone out cannot have its media changed underneath it.
 */
class SocialMediaController extends Controller
{
    private const MAX_ITEMS = 10;

    private const KINDS = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];

    public function store(Request $request, int $id): JsonResponse
    {
        $post = $this->postFor($request, $id);

        if (in_array($post->status, [SocialPost::STATUS_PUBLISHING, SocialPost::STATUS_PUBLISHED, SocialPost::STATUS_PARTIAL], true)) {
            return $this->refusal('post_locked', 'This post has already gone out; its media can no longer change.');
        }

        $media = (array) ($post->media ?? []);
        if (count($media) >= self::MAX_ITEMS) {
            return $this->refusal('too_many_media', 'A post can carry at most '.self::MAX_ITEMS.' items.');
        }

        $data = $request->validate([
            'file' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
            'alt' => ['nullable', 'string', 'max:200'],
        ]);

        $file = $request->file('file');
        $mime = (string) $file->getMimeType();

        if (! isset(self::KINDS[$mime])) {
            return $this->refusal('unsupported_media', 'Only JPEG, PNG and WebP images are accepted.');
        }

        $path = $file->store("social/{$post->user_id}/{$post->id}", 'public');
        $dimensions = @getimagesize($file->getRealPath()) ?: [null, null];

        $media[] = [
            'path' => $path,
            'disk' => 'public',
            'url' => Storage::disk('public')->url($path),
            'mime' => $mime,
            'bytes' => (int) $file->getSize(),
            'width' => $dimensions[0] ?? null,
            'height' => $dimensions[1] ?? null,
            'alt' => $data['alt'] ?? null,
        ];

        $post->update(['media' => $media]);

        AuditLog::log('social.post_media_added', $request->user()->id, 'social_post', (string) $post->id, [
            'mime' => $mime,
            'bytes' => (int) $file->getSize(),
        ]);

        return response()->json(['success' => true, 'data' => ['media' => $media]], 201);
    }

    public function destroy(Request $request, int $id, int $index): JsonResponse
    {
        $post = $this->postFor($request, $id);

        if (in_array($post->status, [SocialPost::STATUS_PUBLISHING, SocialPost::STATUS_PUBLISHED, SocialPost::STATUS_PARTIAL], true)) {
            return $this->refusal('post_locked', 'This post has already gone out; its media can no longer change.');
        }

        $media = (array) ($post->media ?? []);

        if (! array_key_exists($index, $media)) {
            return $this->refusal('media_not_found', 'That item is not on this post.');
        }

        if (! empty($media[$index]['path'])) {
            Storage::disk((string) ($media[$index]['disk'] ?? 'public'))->delete((string) $media[$index]['path']);
        }

        array_splice($media, $index, 1);
        $post->update(['media' => $media]);

        AuditLog::log('social.post_media_removed', $request->user()->id, 'social_post', (string) $post->id, []);

        return response()->json(['success' => true, 'data' => ['media' => $media]]);
    }

    /** Reorder the items: the order a reviewer sets is the order that goes out. */
    public function reorder(Request $request, int $id): JsonResponse
    {
        $post = $this->postFor($request, $id);

        if (in_array($post->status, [SocialPost::STATUS_PUBLISHING, SocialPost::STATUS_PUBLISHED, SocialPost::STATUS_PARTIAL], true)) {
            return $this->refusal('post_locked', 'This post has already gone out; its media can no longer change.');
        }

        $data = $request->validate([
            'order' => ['required', 'array'],
            'order.*' => ['integer', 'min:0'],
        ]);

        $media = array_values((array) ($post->media ?? []));
        $order = $data['order'];

        if (count($order) !== count($media) || count(array_unique($order)) !== count($media)) {
            return $this->refusal('bad_order', 'The order must list every item on the post exactly once.');
        }

        $sorted = [];
        foreach ($order as $index) {
            if (! array_key_exists($index, $media)) {
                return $this->refusal('bad_order', 'The order must list every item on the post exactly once.');
            }
            $sorted[] = $media[$index];
        }

        $post->update(['media' => $sorted]);

        AuditLog::log('social.post_media_reordered', $request->user()->id, 'social_post', (string) $post->id, []);

        return response()->json(['success' => true, 'data' => ['media' => $sorted]]);
    }

    /** A post from another tenant answers exactly like one that does not exist. */
    private function postFor(Request $request, int $id): SocialPost
    {
        return SocialPost::where('user_id', $request->user()->tenantId())->findOrFail($id);
    }

    private function refusal(string $code, string $message): JsonResponse
    {
        return response()->json([
            'success' => false,
            'error' => ['code' => $code, 'message' => $message],
        ], 422);
    }
}
