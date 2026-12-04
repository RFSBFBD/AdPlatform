<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AgencyBranding extends Model
{
    protected $table = 'agency_branding';

    protected $fillable = ['user_id', 'display_name', 'logo_url', 'brand_color', 'show_powered_by'];

    protected $casts = ['show_powered_by' => 'boolean'];

    /** Identity a client sees: the client's own colour and logo win, then the agency's. Never invents a name. */
    public static function forClient(Client $client): array
    {
        $b = static::where('user_id', $client->user_id)->first();

        return [
            'agency_name' => $b?->display_name,
            'logo_url' => $client->logo_url ?: $b?->logo_url,
            'brand_color' => $client->brand_color ?: $b?->brand_color,
            'show_powered_by' => static::effectiveShow($client->user_id, $b),
        ];
    }

    /** The plan decides: plans that may not hide the line always show it, whatever is stored. */
    public static function effectiveShow(int $ownerId, ?self $b): bool
    {
        $owner = User::find($ownerId);
        if (! $owner || ! app(\App\Services\Billing\PlanLimits::class)->canHidePoweredBy($owner)) {
            return true;
        }

        return $b ? $b->show_powered_by : true;
    }
}
