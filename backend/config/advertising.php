<?php

// Channels offered to users. Adapters for other channels stay in the codebase but are switched off.
// Set ADVERTISING_ENABLED_PROVIDERS=all to turn every adapter back on.
return [
    'enabled_providers' => array_values(array_filter(array_map('trim', explode(',', (string) env('ADVERTISING_ENABLED_PROVIDERS', 'meta,google,tiktok,snapchat,x'))))),
];
