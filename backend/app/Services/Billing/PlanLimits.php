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
        $plan = $u->subscription?->plan ?? 'trial';

        return config("platform.plans.$plan") ? $plan : 'trial';
    }

    /** The platform owner is never limited. An account with no subscription row was created by the owner by hand (agency sign-ups always get one), so it is not limited either. */
    public function exempt(User $u): bool
    {
        return $u->isPlatformAdmin() || $u->subscription === null;
    }

    public function config(User $u): array
    {
        return config('platform.plans.'.$this->planKey($u));
    }

    /** @return int|null null = unlimited */
    public function workspaceLimit(User $u): ?int
    {
        if ($this->exempt($u)) {
            return null;
        }
        $base = $this->config($u)['workspaces'];

        return $base === null ? null : $base + (int) ($u->subscription?->extra_workspaces ?? 0);
    }

    public function platformLimit(User $u): ?int
    {
        return $this->exempt($u) ? null : $this->config($u)['platforms'];
    }

    public function workspaceCount(User $u): int
    {
        return Client::where('user_id', $u->id)->count();
    }

    public function platformsUsed(User $u): array
    {
        return ConnectedAdAccount::withoutGlobalScopes()->where('user_id', $u->id)->distinct()->pluck('provider')->map(fn ($p) => strtolower($p))->values()->all();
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
