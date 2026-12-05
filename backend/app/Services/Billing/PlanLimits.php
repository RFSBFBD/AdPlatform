<?php

namespace App\Services\Billing;

use App\Exceptions\PlanLimitException;
use App\Models\AgencySubscription;
use App\Models\Client;
use App\Models\ConnectedAdAccount;
use App\Models\User;

/** Resolves a user's plan limits from config('platform.plans') and the subscription row, and enforces them. */
class PlanLimits
{
    public function planKey(User $u): string
    {
        $u = $u->tenant();
        $plan = $u->subscription?->plan ?? 'trial';

        // A plan row edited in the admin panel wins; config stays as the fallback.
        if (\App\Models\Plan::limits($plan) !== null || config("platform.plans.$plan")) {
            return $plan;
        }

        return 'trial';
    }

    /** The platform owner is never limited. An account with no subscription row was created by the owner by hand (agency sign-ups always get one), so it is not limited either. */
    public function exempt(User $u): bool
    {
        $u = $u->tenant();
        return $u->isPlatformAdmin() || $u->subscription === null;
    }

    /** Only Agency, Pro and Enterprise (and the exempt platform owner) may hide the "Powered by Qarrarat" line. */
    public function canHidePoweredBy(User $u): bool
    {
        $u = $u->tenant();

        return $this->exempt($u) || (bool) ($this->config($u)['hide_powered_by'] ?? false);
    }

    public function config(User $u): array
    {
        $u = $u->tenant();
        $key = $this->planKey($u);
        $base = (array) config('platform.plans.' . $key, []);
        $row = \App\Models\Plan::limits($key);

        // The database row is the truth for limits the owner can edit; anything it
        // leaves empty keeps the config value so an old plan never loses a field.
        if ($row === null) {
            return $base;
        }

        $merged = $base;
        foreach ($row as $field => $value) {
            if ($value !== null) {
                $merged[$field] = $value;
            }
        }
        $merged['label'] = $merged['label'] ?? $key;

        return $merged;
    }

    /** @return int|null null = unlimited */
    public function workspaceLimit(User $u): ?int
    {
        $u = $u->tenant();
        if ($this->exempt($u)) {
            return null;
        }
        $base = $this->config($u)['workspaces'];

        return $base === null ? null : $base + (int) ($u->subscription?->extra_workspaces ?? 0);
    }

    /** @return int|null null = unlimited */
    public function seatLimit(User $u): ?int
    {
        $u = $u->tenant();

        return $this->exempt($u) ? null : $this->config($u)['seats'];
    }

    /** The owner plus members plus invitations still waiting. */
    public function seatsUsed(User $u): int
    {
        $id = $u->tenantId();

        return 1 + User::where('agency_owner_id', $id)->count()
            + \App\Models\TeamInvitation::where('agency_owner_id', $id)->whereNull('accepted_at')->whereNull('revoked_at')->where('expires_at', '>', now())->count();
    }

    public function assertCanAddSeat(User $u): void
    {
        $limit = $this->seatLimit($u);
        $used = $this->seatsUsed($u);
        if ($limit !== null && $used >= $limit) {
            throw new PlanLimitException('PLAN_LIMIT_SEATS',
                "Your plan includes {$limit} team seats and {$used} are used (members and pending invitations). Upgrade to add more.",
                ['limit' => $limit, 'used' => $used]);
        }
    }

    public function platformLimit(User $u): ?int
    {
        $u = $u->tenant();
        return $this->exempt($u) ? null : $this->config($u)['platforms'];
    }

    public function workspaceCount(User $u): int
    {
        $u = $u->tenant();
        return Client::where('user_id', $u->tenantId())->count();
    }

    public function platformsUsed(User $u): array
    {
        $u = $u->tenant();
        return ConnectedAdAccount::withoutGlobalScopes()->where('user_id', $u->tenantId())->distinct()->pluck('provider')->map(fn ($p) => strtolower($p))->values()->all();
    }

    public function assertCanCreateWorkspace(User $u): void
    {
        $limit = $this->workspaceLimit($u);
        $used = $this->workspaceCount($u);
        if ($limit !== null && $used >= $limit) {
            throw new PlanLimitException('PLAN_LIMIT_WORKSPACES',
                "Your plan includes {$limit} client workspaces and you have {$used}. Upgrade or add an extra workspace (".config('platform.extra_workspace_price_egp').' EGP per month).',
                ['limit' => $limit, 'used' => $used]);
        }
    }

    public function assertCanUsePlatform(User $u, string $provider): void
    {
        $limit = $this->platformLimit($u);
        $used = $this->platformsUsed($u);
        $provider = strtolower($provider);
        if ($limit !== null && ! in_array($provider, $used, true) && count($used) >= $limit) {
            throw new PlanLimitException('PLAN_LIMIT_PLATFORMS',
                "Your plan includes {$limit} ad platforms and {$limit} are already connected. Upgrade to connect another.",
                ['limit' => $limit, 'used' => count($used)]);
        }
    }

    /** Price for the chosen interval: yearly = annual_months x monthly. null when the plan is custom priced. */
    public function price(string $plan, string $interval): ?int
    {
        $m = config("platform.plans.$plan.price_egp");

        return $m === null ? null : ($interval === 'yearly' ? $m * (int) config('platform.annual_months') : $m);
    }
}
