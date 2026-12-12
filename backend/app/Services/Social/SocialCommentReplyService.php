<?php

namespace App\Services\Social;

use App\Models\SocialComment;
use App\Models\User;
use App\Services\Ai\AiManager;

/**
 * Drafts a reply to a comment with the platform's own AI path, and stops there: the draft goes back to
 * the owner for review. Nothing here sends anything to a provider, and a placeholder AI key yields no
 * draft at all rather than canned text pretending to be one.
 */
class SocialCommentReplyService
{
    public function __construct(private AiManager $ai) {}

    /** @return array{draft: string}|null null when no usable AI provider is configured */
    public function draft(User $user, SocialComment $comment): ?array
    {
        $account = $comment->account;
        $page = $account?->name ?? 'الصفحة';
        $mode = $account?->ai_comment_mode ?? 'off';

        $system = implode("\n", [
            'أنت تكتب ردودًا على كومنتات صفحة تجارية على السوشيال ميديا.',
            "اسم الصفحة: {$page}.",
            'اكتب ردًا قصيرًا ومهذبًا بنفس لغة الكومنت، من غير وعود أسعار أو مواعيد مش موجودة في النص.',
            'لو الكومنت سؤال مش عندك إجابته، اطلب من العميل يبعتلنا رسالة خاصة بدل ما تخترع إجابة.',
            'ماتكتبش أكتر من 3 سطور، وماتستخدمش إيموجي كتير.',
            'رد بـJSON فيه مفتاح واحد اسمه reply.',
        ]);

        $userPrompt = implode("\n", [
            "الكومنت من: {$comment->author_name}",
            "نص الكومنت: {$comment->body}",
            $mode === 'suggest' ? 'ملاحظة: صاحب الصفحة بيراجع كل رد قبل الإرسال.' : '',
            'اكتب الرد.',
        ]);

        try {
            $result = $this->ai->completeJson($user, $system, trim($userPrompt), 'social_comment_reply');
        } catch (\RuntimeException $e) {
            // No AI key configured (or the provider refused). No draft, and no invented text either.
            return null;
        }

        if (! is_array($result)) {
            return null;
        }

        $draft = trim((string) ($result['reply'] ?? ''));

        return $draft === '' ? null : ['draft' => $draft];
    }
}
