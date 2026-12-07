<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\PlanLimitException;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Client;
use App\Models\TeamInvitation;
use App\Models\User;
use App\Services\Billing\PlanLimits;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * An agency's own team. Only the agency owner (not a member) manages it, and only inside that agency:
 * members are users whose agency_owner_id is the owner. Roles offered to members are the three that never
 * carry platform powers (manage-users, manage-developers): Agency (manager), Analyst, Viewer.
 */
class TeamController extends Controller
{
    public const ROLES = ['Agency', 'Analyst', 'Viewer'];

    public function __construct(private PlanLimits $limits) {}

    private function deny(): JsonResponse
    {
        return response()->json(['success' => false, 'error' => ['code' => 'OWNER_ONLY', 'message' => 'Only the agency owner can manage the team.']], 403);
    }

    private function clientIds(Request $r, ?array $ids): array
    {
        return Client::where('user_id', $r->user()->tenantId())->whereIn('id', $ids ?? [])->pluck('id')->map(fn ($i) => (int) $i)->all();
    }

    private function shapeMember(User $m): array
    {
        return [
            'id' => $m->id, 'name' => $m->name, 'email' => $m->email, 'status' => $m->status,
            'role' => $m->getRoleNames()->first(),
            'client_ids' => DB::table('client_user')->where('user_id', $m->id)->pluck('client_id')->all(),
            'created_at' => $m->created_at?->toIso8601String(),
        ];
    }

    public function index(Request $r): JsonResponse
    {
        if ($r->user()->isMember()) {
            return $this->deny();
        }
        $id = $r->user()->tenantId();
        $members = User::where('agency_owner_id', $id)->orderBy('id')->get();
        $invites = TeamInvitation::where('agency_owner_id', $id)->whereNull('accepted_at')->whereNull('revoked_at')->where('expires_at', '>', now())->orderByDesc('id')->get();

        return response()->json(['success' => true, 'data' => [
            'owner' => ['id' => $r->user()->id, 'name' => $r->user()->name, 'email' => $r->user()->email],
            'members' => $members->map(fn ($m) => $this->shapeMember($m))->values(),
            'invitations' => $invites->map(fn ($i) => ['id' => $i->id, 'email' => $i->email, 'name' => $i->name, 'role' => $i->role, 'client_ids' => $i->client_ids ?? [], 'expires_at' => $i->expires_at->toIso8601String()])->values(),
            'roles' => self::ROLES,
            'seats' => ['limit' => $this->limits->seatLimit($r->user()), 'used' => $this->limits->seatsUsed($r->user())],
        ]]);
    }

    /** Create an invitation. No email is sent (no mail service is connected): the one-time link is returned once for the owner to send. */
    public function invite(Request $r): JsonResponse
    {
        if ($r->user()->isMember()) {
            return $this->deny();
        }
        $v = $r->validate([
            'email' => ['required', 'email', 'max:190'],
            'name' => 'nullable|string|max:150',
            'role' => ['required', Rule::in(self::ROLES)],
            'client_ids' => 'nullable|array',
            'client_ids.*' => 'integer',
        ]);
        $email = strtolower($v['email']);
        if (User::withTrashed()->whereRaw('lower(email) = ?', [$email])->exists()) {
            return response()->json(['success' => false, 'error' => ['code' => 'EMAIL_TAKEN', 'message' => 'This email already has an account.']], 422);
        }
        $clientIds = $this->clientIds($r, $v['client_ids'] ?? null);
        if (($v['client_ids'] ?? []) !== [] && count($clientIds) !== count(array_unique($v['client_ids']))) {
            return response()->json(['success' => false, 'error' => ['code' => 'CLIENT_NOT_FOUND', 'message' => 'One of the selected client workspaces does not exist.']], 422);
        }
        try {
            $this->limits->assertCanAddSeat($r->user());
        } catch (PlanLimitException $e) {
            return response()->json(['success' => false, 'error' => ['code' => $e->limitCode, 'message' => $e->getMessage(), 'details' => $e->details]], 422);
        }
        TeamInvitation::where('agency_owner_id', $r->user()->tenantId())->whereRaw('lower(email) = ?', [$email])->whereNull('accepted_at')->whereNull('revoked_at')->update(['revoked_at' => now()]);
        $token = Str::random(48);
        $inv = TeamInvitation::create([
            'agency_owner_id' => $r->user()->tenantId(), 'invited_by' => $r->user()->id, 'email' => $email, 'name' => $v['name'] ?? null,
            'role' => $v['role'], 'client_ids' => $clientIds ?: null, 'token_hash' => TeamInvitation::hash($token), 'expires_at' => now()->addDays(7),
        ]);
        AuditLog::log('team.invited', $r->user()->id, 'TeamInvitation', (string) $inv->id, ['email' => $email, 'role' => $v['role']]);

        return response()->json(['success' => true, 'data' => ['id' => $inv->id, 'email' => $email, 'role' => $inv->role, 'token' => $token, 'path' => '/accept-invite/'.$token, 'expires_at' => $inv->expires_at->toIso8601String()]], 201);
    }

    public function revokeInvitation(Request $r, int $id): JsonResponse
    {
        if ($r->user()->isMember()) {
            return $this->deny();
        }
        $inv = TeamInvitation::where('agency_owner_id', $r->user()->tenantId())->findOrFail($id);
        $inv->update(['revoked_at' => now()]);
        AuditLog::log('team.invitation_revoked', $r->user()->id, 'TeamInvitation', (string) $inv->id, ['email' => $inv->email]);

        return response()->json(['success' => true]);
    }

    public function update(Request $r, int $id): JsonResponse
    {
        if ($r->user()->isMember()) {
            return $this->deny();
        }
        $v = $r->validate(['role' => ['sometimes', Rule::in(self::ROLES)], 'client_ids' => 'sometimes|nullable|array', 'client_ids.*' => 'integer', 'status' => ['sometimes', Rule::in(['active', 'suspended'])]]);
        $m = User::where('agency_owner_id', $r->user()->tenantId())->findOrFail($id);
        DB::transaction(function () use ($v, $m, $r) {
            if (isset($v['role'])) {
                $m->syncRoles([$v['role']]);
            }
            if (array_key_exists('client_ids', $v)) {
                DB::table('client_user')->where('user_id', $m->id)->delete();
                foreach ($this->clientIds($r, $v['client_ids']) as $cid) {
                    DB::table('client_user')->insert(['user_id' => $m->id, 'client_id' => $cid]);
                }
            }
            if (isset($v['status'])) {
                $m->update(['status' => $v['status']]);
                if ($v['status'] !== 'active') {
                    $m->tokens()->delete();
                }
            }
        });
        AuditLog::log('team.member_updated', $r->user()->id, 'User', (string) $m->id, $v);

        return response()->json(['success' => true, 'data' => $this->shapeMember($m->fresh())]);
    }

    public function destroy(Request $r, int $id): JsonResponse
    {
        if ($r->user()->isMember()) {
            return $this->deny();
        }
        $m = User::where('agency_owner_id', $r->user()->tenantId())->findOrFail($id);
        $m->tokens()->delete();
        DB::table('client_user')->where('user_id', $m->id)->delete();
        AuditLog::log('team.member_removed', $r->user()->id, 'User', (string) $m->id, ['email' => $m->email]);
        $m->delete();

        return response()->json(['success' => true]);
    }

    /** Public: what an invitation link is for, so the page can greet the invitee. */
    public function showInvitation(string $token): JsonResponse
    {
        $inv = TeamInvitation::where('token_hash', TeamInvitation::hash($token))->first();
        if (! $inv || ! $inv->isOpen()) {
            return response()->json(['success' => false, 'error' => ['code' => 'INVITATION_INVALID', 'message' => 'This invitation is not valid any more. Ask the agency for a new one.']], 404);
        }

        return response()->json(['success' => true, 'data' => ['email' => $inv->email, 'name' => $inv->name, 'role' => $inv->role, 'agency' => User::find($inv->agency_owner_id)?->name]]);
    }

    /** Public: the invitee sets a password and joins. Seat limit is checked again at this point. */
    public function accept(Request $r, string $token): JsonResponse
    {
        $v = $r->validate(['name' => 'required|string|max:150', 'password' => ['required', 'string', 'max:200', \Illuminate\Validation\Rules\Password::defaults()]]);
        $inv = TeamInvitation::where('token_hash', TeamInvitation::hash($token))->first();
        if (! $inv || ! $inv->isOpen()) {
            return response()->json(['success' => false, 'error' => ['code' => 'INVITATION_INVALID', 'message' => 'This invitation is not valid any more. Ask the agency for a new one.']], 404);
        }
        $owner = User::find($inv->agency_owner_id);
        if (! $owner || $owner->status !== 'active') {
            return response()->json(['success' => false, 'error' => ['code' => 'ACCOUNT_SUSPENDED', 'message' => 'This agency account is not active.']], 403);
        }
        if (User::withTrashed()->whereRaw('lower(email) = ?', [strtolower($inv->email)])->exists()) {
            return response()->json(['success' => false, 'error' => ['code' => 'EMAIL_TAKEN', 'message' => 'This email already has an account.']], 422);
        }
        $user = DB::transaction(function () use ($inv, $v) {
            $u = User::create(['name' => $v['name'], 'email' => $inv->email, 'password' => $v['password'], 'status' => 'active', 'agency_owner_id' => $inv->agency_owner_id]);
            $u->forceFill(['email_verified_at' => now()])->save();
            $u->assignRole($inv->role);
            foreach ($inv->client_ids ?? [] as $cid) {
                DB::table('client_user')->insert(['user_id' => $u->id, 'client_id' => $cid]);
            }
            $inv->update(['accepted_at' => now()]);

            return $u;
        });
        AuditLog::log('team.invitation_accepted', $user->id, 'TeamInvitation', (string) $inv->id, ['email' => $inv->email, 'role' => $inv->role]);

        return response()->json(['success' => true, 'data' => ['message' => 'Account created. You can sign in now.', 'email' => $user->email]], 201);
    }
}
