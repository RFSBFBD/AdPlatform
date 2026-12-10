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
        $identity = static::forOwner((int) $client->user_id);
        $identity['logo_url'] = $client->logo_url ?: $identity['logo_url'];
        $identity['brand_color'] = $client->brand_color ?: $identity['brand_color'];

        return $identity;
    }

    /** The agency's own identity, for reports that cover the workspace itself rather than one client. */
    public static function forOwner(int $ownerId): array
    {
        $b = static::where('user_id', $ownerId)->first();

        return [
            'agency_name' => $b?->display_name,
            'logo_url' => $b?->logo_url,
            'brand_color' => $b?->brand_color,
            'show_powered_by' => static::effectiveShow($ownerId, $b),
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
