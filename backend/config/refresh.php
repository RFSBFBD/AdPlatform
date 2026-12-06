<?php

return [
    /*
     * The client's own "refresh the numbers" button.
     *
     * cooldown_seconds is the minimum gap between two pulls of the same ad account.
     * It exists to keep the button from turning into a way to hammer the providers'
     * APIs: a client pressing it repeatedly should not cost anyone a rate limit.
     */
    'cooldown_seconds' => (int) env('WORKSPACE_REFRESH_COOLDOWN', 300),

    /*
     * One press pulls at most this many accounts, so a very large workspace cannot
     * hold an HTTP request open for minutes.
     */
    'max_accounts' => (int) env('WORKSPACE_REFRESH_MAX_ACCOUNTS', 25),
];
