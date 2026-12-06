<?php

namespace App\Services\Assistant;

use RuntimeException;

/** The provider refused or failed. The message carries the status only, never the response body or the key. */
class AssistantProviderException extends RuntimeException
{
}
