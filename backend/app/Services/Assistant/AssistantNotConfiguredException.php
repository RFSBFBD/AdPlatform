<?php

namespace App\Services\Assistant;

use RuntimeException;

/** No provider and key are available, so no answer can be produced. Never answered with canned text. */
class AssistantNotConfiguredException extends RuntimeException
{
}
