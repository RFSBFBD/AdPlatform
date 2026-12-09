<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Models\Role;
use Spatie\Permission\Models\Permission;

class RoleAndPermissionSeeder extends Seeder
{
    public function run(): void
    {
        // Reset cached roles and permissions
        app()[\Spatie\Permission\PermissionRegistrar::class]->forgetCachedPermissions();

        // Core permissions
        $permissions = [
            'view-analytics',
            'export-reports',
            'manage-accounts',
            'sync-campaigns',
            'manage-developers',
            'manage-users',
            'manage-ai',
        ];

        foreach ($permissions as $perm) {
            Permission::findOrCreate($perm, 'web');
        }

        // Roles definition
        $ownerRole = Role::findOrCreate('Owner', 'web');
        $ownerRole->syncPermissions(Permission::all());

        $adminRole = Role::findOrCreate('Admin', 'web');
        $adminRole->syncPermissions([
            'view-analytics',
            'export-reports',
            'manage-accounts',
            'sync-campaigns',
            'manage-developers',
            'manage-users',
            'manage-ai',
        ]);

        $analystRole = Role::findOrCreate('Analyst', 'web');
        $analystRole->syncPermissions([
            'view-analytics',
            'export-reports',
            'sync-campaigns',
        ]);

        // Self-serve agency (public signup). Same day-to-day powers as an Owner of its own
        // tenant, but never manage-users or manage-developers: the users routes are platform-admin only.
        $agencyRole = Role::findOrCreate('Agency', 'web');
        $agencyRole->syncPermissions([
            'view-analytics',
            'export-reports',
            'manage-accounts',
            'sync-campaigns',
            'manage-ai',
        ]);

        $viewerRole = Role::findOrCreate('Viewer', 'web');
        $viewerRole->syncPermissions([
            'view-analytics',
        ]);

        // Bootstrap owner. There is no built-in password: it comes from ADMIN_BOOTSTRAP_PASSWORD.
        // In production, without that variable no owner is created. Elsewhere a random one is generated
        // (reset it with the password-reset flow).
        $bootstrapPassword = env('ADMIN_BOOTSTRAP_PASSWORD');
        if (!$bootstrapPassword && app()->environment('production')) {
            return;
        }

        // Never create an account that cannot receive mail: a blank or malformed ADMIN_BOOTSTRAP_EMAIL
        // used to produce an owner with an empty address, which nobody can log into or reset.
        $bootstrapEmail = \App\Support\PlatformAdminEmails::bootstrapEmail(env('ADMIN_BOOTSTRAP_EMAIL'));
        if (! \App\Support\PlatformAdminEmails::isUsableEmail($bootstrapEmail)) {
            return;
        }

        $owner = User::firstOrCreate(
            ['email' => $bootstrapEmail],
            [
                'name' => 'System Owner',
                'password' => Hash::make($bootstrapPassword ?: \Illuminate\Support\Str::random(32)),
                'status' => 'active',
            ]
        );

        if (!$owner->hasRole('Owner')) {
            $owner->assignRole('Owner');
        }
    }
}
