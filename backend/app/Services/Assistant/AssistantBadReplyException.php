<?php

namespace App\Services\Assistant;

use RuntimeException;

/** The model answered outside the protocol (not a tool call, not an answer). */
class AssistantBadReplyException extends RuntimeException
{
}
