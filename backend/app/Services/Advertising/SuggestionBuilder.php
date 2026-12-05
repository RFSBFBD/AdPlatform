<?php

namespace App\Services\Advertising;

/**
 * Read-only suggestions built only from (a) the pulled-data coverage and (b) the OR result.
 * Every item cites the exact fields it came from. No numbers are computed here and nothing is
 * applied: the OR numbers are relayed as the OR engine returned them, with their assumption label.
 */
class SuggestionBuilder
{
    private const LABEL = ['meta' => 'Meta Ads', 'google' => 'Google Ads', 'tiktok' => 'TikTok Ads', 'snapchat' => 'Snapchat Ads'];

    public function build(array $coverage, array $or): array
    {
        $out = [];
        foreach ($coverage['platforms'] ?? [] as $p) {
            $name = self::LABEL[$p['provider']] ?? $p['provider'];
            $pv = $p['provider'];
            if ($p['status'] === 'not_connected') {
                $out[] = $this->item('data', $pv, 'info', __('ui.suggest.connect', ['name' => $name]), __('ui.suggest.connect_body', ['name' => $name]), [['pulled_data', "$pv.status", 'not_connected']]);
                continue;
            }
            foreach ($p['accounts'] as $a) {
                if (($a['last_sync_status'] ?? null) === 'failed') {
                    $out[] = $this->item('data', $pv, 'attention', __('ui.suggest.fix_sync', ['name' => $name]), __('ui.suggest.fix_sync_body', ['account' => $a['name'] ?? 'this account']), [['pulled_data', "$pv.accounts.last_sync_error", (string) ($a['last_sync_error'] ?? '')]]);
                }
            }
            if ($p['status'] === 'connected_no_data') {
                $out[] = $this->item('data', $pv, 'attention', __('ui.suggest.no_rows', ['name' => $name]), __('ui.suggest.no_rows_body', ['name' => $name]), [['pulled_data', "$pv.status", 'connected_no_data']]);
            } elseif (empty($p['has_conversion_value'])) {
                $out[] = $this->item('data', $pv, 'attention', __('ui.suggest.no_purchase_value', ['name' => $name]), __('ui.suggest.no_purchase_value_body', ['name' => $name]), [['pulled_data', "$pv.has_conversion_value", 'false']]);
            }
            if ($pv === 'snapchat' && $p['status'] === 'data_available') {
                $out[] = $this->item('data', $pv, 'info', __('ui.suggest.snapchat_limits'), __('ui.suggest.snapchat_limits_body'), [['pulled_data', 'snapchat.has_campaign_level_rows', $p['has_campaign_level_rows'] ? 'true' : 'false']]);
            }
        }

        $status = $or['status'] ?? 'insufficient_data';
        if ($status !== 'ok') {
            $out[] = $this->item('or', null, 'info', __('ui.suggest.no_scenario'), __('ui.suggest.no_scenario_body', ['message' => (string) ($or['status_message'] ?? __('ui.suggest.or_no_allocation'))]), [['or_result', 'status', (string) $status]]);
            return $out;
        }

        foreach ($or['channel_allocations'] ?? [] as $al) {
            $ch = $al['channel'];
            $name = $al['display_name'] ?? $ch;
            $act = $al['action'] ?? null;
            if ($act === 'SCALE_UP' || $act === 'SCALE_DOWN') {
                $title = __($act === 'SCALE_UP' ? 'ui.suggest.raise' : 'ui.suggest.hold_back', ['name' => $name]);
                $out[] = $this->item('budget', $ch, 'scenario', $title,
                    __('ui.suggest.scenario_body', ['name' => $name, 'optimal' => $al['optimal_spend'], 'baseline' => $al['baseline_spend_same_budget'], 'currentx' => $al['marginal_roas_current'], 'optimal_roasx' => $al['marginal_roas_optimal']]),
                    [['or_result', "channel_allocations.$ch.optimal_spend", (string) $al['optimal_spend']], ['or_result', "channel_allocations.$ch.baseline_spend_same_budget", (string) $al['baseline_spend_same_budget']], ['or_result', "channel_allocations.$ch.marginal_roas_current", (string) $al['marginal_roas_current']]]);
            }
        }
        foreach ($or['warnings'] ?? [] as $w) {
            if (stripos((string) $w, 'excluded') !== false) {
                $out[] = $this->item('budget', null, 'attention', __('ui.suggest.excluded'), (string) $w, [['or_result', 'warnings', 'excluded channel']]);
            }
        }
        return $out;
    }

    private function item(string $kind, ?string $platform, string $severity, string $title, string $text, array $evidence): array
    {
        return [
            'kind' => $kind,
            'platform' => $platform,
            'severity' => $severity,
            'title' => $title,
            'text' => $text,
            'evidence' => array_map(fn($e) => ['source' => $e[0], 'field' => $e[1], 'value' => $e[2]], $evidence),
            'mode' => 'suggestion_only',
        ];
    }
}
