<?php

/** Backend-written text the user sees in the app. English is the source wording; ar/ui.php mirrors it. */
return [
    'suggest' => [
        'connect' => 'Connect :name to include it',
        'connect_body' => ':name has no connected account, so it has no data and is not part of any analysis.',
        'fix_sync' => 'Fix the failed sync for :name',
        'fix_sync_body' => 'The last sync of :account failed. Reconnect or retry before relying on its numbers.',
        'no_rows' => 'No report rows pulled for :name',
        'no_rows_body' => ':name is connected but no report rows exist in the period, so nothing can be said about its performance.',
        'no_purchase_value' => ':name has no purchase value',
        'no_purchase_value_body' => 'Without purchase value, :name cannot be scored for return and is left out of the OR model. Check that purchase tracking is set up for it.',
        'snapchat_limits' => 'Read Snapchat numbers with its limits',
        'snapchat_limits_body' => 'The implemented bare Snapchat account endpoint supports spend inspection only. Stored delivery and purchase rows are not a supported analytical source; no budget recommendation is available.',
        'no_scenario' => 'No budget scenario was produced',
        'or_no_allocation' => 'The OR engine produced no allocation.',
        'no_scenario_body' => ':message No budget suggestion is made without it.',
        'raise' => 'Consider raising :name spend (scenario)',
        'hold_back' => 'Consider holding back :name spend (scenario)',
        'scenario_body' => 'Under the assumed response curve, the OR scenario puts :name at :optimal versus :baseline in its same-total-spend baseline (marginal ROAS :currentx now, :optimal_roasx at the scenario). This is an assumption-based scenario, not a prediction.',
        'excluded' => 'A channel was left out of the OR scenario',
    ],
    'dq' => [
        'completeness_fail' => 'Only :days of :window window days have data (:missing missing). Delayed conversions and reporting lag can cause recent gaps.',
        'completeness_pass' => 'All :window window days have data.',
        'no_dated_rows' => 'No dated rows at all.',
        'freshness_fail' => 'Latest data day is :latest (:days days before today). Ad platforms report with a lag; very recent days may still change.',
        'freshness_pass' => 'Latest data day is :latest.',
        'currency_unknown' => 'Currency is unknown; amounts cannot be interpreted or compared.',
        'currency_mixed' => 'Multiple currencies inside one channel: :list.',
        'currency_pass' => 'Single currency: :currency.',
        'no_conversion_value' => 'No conversion value reported: return-based metrics (ROAS, revenue curves) are impossible for this channel.',
        'conversion_value_pass' => 'Conversion value is reported.',
        'duplicates_fail' => ':count duplicate rows detected for the same entity/day.',
        'duplicates_pass' => 'No duplicate entity/day rows.',
        'sync_failed' => ':count failed sync run(s) in the window; the last successful sync governs freshness.',
        'sync_pass' => 'No failed sync runs in the window.',
        'no_channel_data' => 'No channel data at all.',
    ],
    'guard' => [
        'meta_definitions' => 'Legacy, missing or differing Meta outcome definitions cannot support this analysis. Narrow the history or verify and reimport it; no rows were repaired.',
    ],
];
