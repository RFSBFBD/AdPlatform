<?php

namespace App\Services\Social;

use App\Models\SocialAccount;

/**
 * One shape for a connected account on the wire, shared by every endpoint that returns one, so a
 * token can never leak through a second copy of this mapping.
 */
class SocialAccountPayload
{
    public static function from(SocialAccount $account): array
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
}
