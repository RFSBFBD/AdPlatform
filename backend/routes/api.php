<?php

use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\GoogleAuthController;
use App\Http\Controllers\Api\V1\PasswordResetController;
use App\Http\Controllers\Api\V1\UserController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Facades\Route;

// Prefix all API routes with /v1
Route::prefix('v1')->group(function () {

    // 1. System Health Check Endpoint
    // The external scheduler (GitHub Actions) is the only thing that runs the scheduled
    // work, because Render runs the web server only. It proves who it is with the
    // short-lived OIDC token GitHub mints for this repository, so there is no shared
    // secret to configure, leak or rotate.
    Route::post('/internal/cron/run', function () {
        $result = app(\App\Services\Ops\ScheduledJobRunner::class)->runDue();

        return response()->json(['success' => $result['ok']] + $result, $result['ok'] ? 200 : 500);
    })->middleware([\App\Http\Middleware\EnsureGithubOidc::class, 'throttle:cron']);

    Route::get('/health', function () {
        $dbStatus = 'unhealthy';
        $redisStatus = 'not_used';

        try {
            DB::connection()->getPdo();
            $dbStatus = 'healthy';
        } catch (\Throwable $e) {
            // Never echo the driver message: it can contain host and credential details.
            $dbStatus = 'unreachable';
        }

        // Redis counts only when cache, queue or sessions are configured to use it (the Vercel setup uses Postgres instead).
        $usesRedis = in_array('redis', [config('cache.default'), config('queue.default'), config('session.driver')], true);
        if ($usesRedis) {
            try {
                Redis::connection()->ping();
                $redisStatus = 'healthy';
            } catch (\Throwable $e) {
                $redisStatus = 'unreachable';
            }
        }

        $isHealthy = $dbStatus === 'healthy' && in_array($redisStatus, ['healthy', 'not_used'], true);

        // A count only: enough to see a deploy apply migrations, without naming them.
        $migrationCount = null;
        if ($dbStatus === 'healthy') {
            try {
                $migrationCount = DB::table('migrations')->count();
            } catch (\Throwable $e) {
                $migrationCount = null;
            }
        }

        // The container entrypoint caches config on every boot, so this file's
        // mtime is the moment the running container started. A null value means
        // the process was not started by the entrypoint.
        $configCachePath = base_path('bootstrap/cache/config.php');
        $configCachedAt = is_file($configCachePath)
            ? date(DATE_ATOM, filemtime($configCachePath))
            : null;

        return response()->json([
            'status' => $isHealthy ? 'healthy' : 'degraded',
            'timestamp' => now()->toIso8601String(),
            'boot' => [
                'entrypoint' => 'render-entrypoint/v1',
                'config_cached_at' => $configCachedAt,
                'routes_cached' => is_file(base_path('bootstrap/cache/routes-v7.php')),
            ],
            'schema' => [
                'applied_migrations' => $migrationCount,
            ],
            'services' => [
                'database' => $dbStatus,
                'redis' => $redisStatus,
            ],
        ], $isHealthy ? 200 : 503);
    });

    // Team invitations (public, token link, rate limited)
    Route::get('/team/invitations/{token}', [\App\Http\Controllers\Api\V1\TeamController::class, 'showInvitation'])->middleware('throttle:invitations-read');
    Route::post('/team/invitations/{token}/accept', [\App\Http\Controllers\Api\V1\TeamController::class, 'accept'])->middleware('throttle:invitations-accept');

    // Read-only client portal (public, token link, rate limited)
    Route::get('/portal/{token}', [\App\Http\Controllers\Api\V1\ClientPortalController::class, 'show'])->middleware('throttle:portal-read');
    Route::get('/portal/{token}/approvals', [\App\Http\Controllers\Api\V1\ApprovalController::class, 'portalList'])->middleware('throttle:portal-read');
    Route::post('/portal/{token}/approvals/{id}/approve', [\App\Http\Controllers\Api\V1\ApprovalController::class, 'portalApprove'])->whereNumber('id')->middleware('throttle:portal-approval');
    Route::post('/portal/{token}/approvals/{id}/request-changes', [\App\Http\Controllers\Api\V1\ApprovalController::class, 'portalRequestChanges'])->whereNumber('id')->middleware('throttle:portal-approval');
    Route::get('/connect/{token}', [\App\Http\Controllers\Api\V1\ClientConnectController::class, 'show'])->middleware('throttle:connect-read');
    Route::get('/plans', [\App\Http\Controllers\Api\V1\BillingController::class, 'plans']);
    Route::get('/plans/catalog', [\App\Http\Controllers\Api\V1\PlanCatalogController::class, 'index']);
    Route::get('/plans/discount/{code}', [\App\Http\Controllers\Api\V1\PlanCatalogController::class, 'discount'])->middleware('throttle:plans-catalog');
    Route::post('/suggestions', [\App\Http\Controllers\Api\V1\AdminInboxController::class, 'store'])->middleware('throttle:suggestions');

    // 2. Authentication Endpoints (Public)
    Route::prefix('auth')->group(function () {
        Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');
        Route::post('/register', [AuthController::class, 'register'])->middleware(['throttle:register', 'throttle:register-email']);
        Route::post('/forgot-password', [PasswordResetController::class, 'forgot'])->middleware(['throttle:forgot-password', 'throttle:forgot-password-email']);
        Route::post('/reset-password', [PasswordResetController::class, 'reset'])->middleware(['throttle:reset-password', 'throttle:reset-password-email']);
        Route::post('/firebase/reset', [\App\Http\Controllers\Api\V1\FirebaseAuthController::class, 'reset'])->middleware('throttle:reset-password');
        Route::post('/firebase/verify', [\App\Http\Controllers\Api\V1\FirebaseAuthController::class, 'verify'])->middleware('throttle:verification-email-verify');
        Route::get('/google/redirect', [GoogleAuthController::class, 'redirect'])->middleware('throttle:google-auth');
        Route::get('/google/callback', [GoogleAuthController::class, 'callback'])->middleware('throttle:google-auth');
        Route::post('/google/exchange', [GoogleAuthController::class, 'exchange'])->middleware('throttle:google-auth');
    });

    // 3. Protected Authenticated Endpoints
    // Anonymous landing-page analytics ingest (opt-in from the browser, rate limited)
    Route::post('/track', [\App\Http\Controllers\Api\V1\SiteTrackingController::class, 'track'])->middleware('throttle:site-track');
    // OAuth return leg. Public: the provider redirects the browser here with a code, and the state that
    // was created before the redirect identifies the user. The code is exchanged server side.
    Route::get('/integrations/oauth/{provider}/callback', [\App\Http\Controllers\Api\V1\IntegrationController::class, 'handleProviderCallback'])
        ->whereIn('provider', ['meta', 'google', 'tiktok', 'snapchat', 'x', 'linkedin', 'amazon', 'microsoft', 'outbrain', 'apple', 'spotify', 'reddit', 'pinterest', 'taboola'])
        ->middleware('throttle:site-track');


    // Provider comment webhooks. Public, so the controller refuses unless a per-provider secret is
    // configured and presented in X-Social-Secret. An unknown account is acknowledged and dropped.
    Route::post('/social/webhooks/{provider}', [\App\Http\Controllers\Api\V1\SocialCommentController::class, 'webhook'])
        ->whereIn('provider', ['meta', 'tiktok', 'x', 'linkedin', 'snapchat'])
        ->middleware('throttle:site-track');
    Route::get('/site-config', [\App\Http\Controllers\Api\V1\SiteTrackingController::class, 'config']);
    Route::delete('/track/{visitorId}', [\App\Http\Controllers\Api\V1\SiteTrackingController::class, 'forget'])->middleware('throttle:site-track-forget');

    // Google sign-up completion: reachable while the account is still pending.
    Route::post('/auth/complete-profile', [GoogleAuthController::class, 'completeProfile'])->middleware('auth:sanctum');

    // Verification codes. The WhatsApp pair is public (a signup has no session yet);
    // the email pair and the status check belong to a signed-in but not yet active account.
    Route::middleware('auth:sanctum')->group(function () {
        // The limited token handed out at signup reaches the status page and the plan
        // request only; a full token passes because it carries the wildcard ability.
        Route::get('/auth/status', [\App\Http\Controllers\Api\V1\AccountStatusController::class, 'show'])->middleware(['throttle:auth-status', 'abilities:account-status']);
        Route::post('/auth/plan-request', [AuthController::class, 'requestPlan'])->middleware('throttle:plan-request');
        Route::post('/auth/verification/email/send', [\App\Http\Controllers\Api\V1\VerificationController::class, 'sendEmail'])->middleware('throttle:verification-email-send');
        Route::post('/auth/verification/email/verify', [\App\Http\Controllers\Api\V1\VerificationController::class, 'verifyEmail'])->middleware('throttle:verification-email-verify');
    });

    // An emailed verification link is opened in a browser that never signed in, so the
    // token inside the link is the only credential these two routes get.
    Route::post('/auth/verification/email/complete', [\App\Http\Controllers\Api\V1\VerificationController::class, 'completeEmailLink'])
        ->middleware('throttle:verification-email-verify');
    Route::post('/auth/verification/email/resend', [\App\Http\Controllers\Api\V1\VerificationController::class, 'resendEmailLink'])
        ->middleware('throttle:verification-email-send');

    Route::middleware(['auth:sanctum', 'active', 'client.workspace'])->group(function () {
        // Client workspaces (agency customers)
        Route::get('/clients', [\App\Http\Controllers\Api\V1\ClientController::class, 'index']);
        Route::post('/clients', [\App\Http\Controllers\Api\V1\ClientController::class, 'store'])->middleware('permission:manage-accounts');
        Route::put('/clients/{id}', [\App\Http\Controllers\Api\V1\ClientController::class, 'update'])->whereNumber('id')->middleware('permission:manage-accounts');
        Route::delete('/clients/{id}', [\App\Http\Controllers\Api\V1\ClientController::class, 'destroy'])->whereNumber('id')->middleware('permission:manage-accounts');
        Route::post('/clients/{id}/portal-link', [\App\Http\Controllers\Api\V1\ClientPortalController::class, 'create'])->whereNumber('id')->middleware('permission:manage-accounts');
        Route::delete('/clients/{id}/portal-link', [\App\Http\Controllers\Api\V1\ClientPortalController::class, 'revoke'])->whereNumber('id')->middleware('permission:manage-accounts');
        Route::post('/clients/{id}/connect-link', [\App\Http\Controllers\Api\V1\ClientConnectController::class, 'create'])->whereNumber('id')->middleware('permission:manage-accounts');
        Route::delete('/clients/{id}/connect-link', [\App\Http\Controllers\Api\V1\ClientConnectController::class, 'revoke'])->whereNumber('id')->middleware('permission:manage-accounts');
        Route::get('/clients/{id}/connect-link', [\App\Http\Controllers\Api\V1\ClientConnectController::class, 'status'])->whereNumber('id')->middleware('permission:manage-accounts');

        // The client's own refresh: pull every ad account of the selected workspace, then
        // recompute the OR decision on the numbers that were just written.
        Route::post('/workspace/refresh', [\App\Http\Controllers\Api\V1\WorkspaceRefreshController::class, 'refresh'])->middleware('throttle:workspace-refresh');

        // Approvals: Analyst and up propose, managers approve internally, the client approves in the portal
        Route::get('/approvals', [\App\Http\Controllers\Api\V1\ApprovalController::class, 'index']);
        Route::post('/approvals', [\App\Http\Controllers\Api\V1\ApprovalController::class, 'store'])->middleware('permission:export-reports');
        Route::put('/approvals/{id}', [\App\Http\Controllers\Api\V1\ApprovalController::class, 'update'])->whereNumber('id')->middleware('permission:export-reports');
        Route::post('/approvals/{id}/submit', [\App\Http\Controllers\Api\V1\ApprovalController::class, 'submit'])->whereNumber('id')->middleware('permission:export-reports');
        Route::post('/approvals/{id}/internal-approve', [\App\Http\Controllers\Api\V1\ApprovalController::class, 'internalApprove'])->whereNumber('id')->middleware('permission:manage-accounts');
        Route::post('/approvals/{id}/internal-reject', [\App\Http\Controllers\Api\V1\ApprovalController::class, 'internalReject'])->whereNumber('id')->middleware('permission:manage-accounts');
        Route::get('/clients/{id}/report', [\App\Http\Controllers\Api\V1\ClientReportController::class, 'show'])->whereNumber('id');
        // The workspace's own report: every connected account, for owners who have no client records.
        Route::get('/reports/portfolio', [\App\Http\Controllers\Api\V1\PortfolioReportController::class, 'show']);
        Route::get('/agency-branding', [\App\Http\Controllers\Api\V1\AgencyBrandingController::class, 'show']);
        Route::put('/agency-branding', [\App\Http\Controllers\Api\V1\AgencyBrandingController::class, 'save'])->middleware('permission:manage-accounts');

        // Budget alerts
        Route::get('/clients/{id}/alert-rule', [\App\Http\Controllers\Api\V1\AlertController::class, 'showRule'])->whereNumber('id');
        Route::put('/clients/{id}/alert-rule', [\App\Http\Controllers\Api\V1\AlertController::class, 'saveRule'])->whereNumber('id')->middleware('permission:manage-accounts');
        Route::delete('/clients/{id}/alert-rule', [\App\Http\Controllers\Api\V1\AlertController::class, 'deleteRule'])->whereNumber('id')->middleware('permission:manage-accounts');
        Route::get('/alerts', [\App\Http\Controllers\Api\V1\AlertController::class, 'index']);
        Route::post('/alerts/evaluate', [\App\Http\Controllers\Api\V1\AlertController::class, 'evaluate'])->middleware('permission:manage-accounts');
        Route::get('/clients/{id}/report-schedule', [\App\Http\Controllers\Api\V1\ReportScheduleController::class, 'show'])->whereNumber('id');
        Route::put('/clients/{id}/report-schedule', [\App\Http\Controllers\Api\V1\ReportScheduleController::class, 'save'])->whereNumber('id')->middleware('permission:manage-accounts');
        Route::delete('/clients/{id}/report-schedule', [\App\Http\Controllers\Api\V1\ReportScheduleController::class, 'destroy'])->whereNumber('id')->middleware('permission:manage-accounts');
        Route::get('/report-notices', [\App\Http\Controllers\Api\V1\ReportScheduleController::class, 'notices']);
        Route::post('/report-notices/{id}/seen', [\App\Http\Controllers\Api\V1\ReportScheduleController::class, 'seen'])->whereNumber('id');
        Route::post('/alerts/{id}/read', [\App\Http\Controllers\Api\V1\AlertController::class, 'markRead'])->whereNumber('id');
        Route::post('/clients/{id}/accounts', [\App\Http\Controllers\Api\V1\ClientController::class, 'assignAccounts'])->whereNumber('id')->middleware('permission:manage-accounts');

        // The agency's own team (agency owner only, enforced in the controller)
        Route::get('/team', [\App\Http\Controllers\Api\V1\TeamController::class, 'index'])->middleware('permission:manage-accounts');
        Route::post('/team/invitations', [\App\Http\Controllers\Api\V1\TeamController::class, 'invite'])->middleware('permission:manage-accounts');
        Route::delete('/team/invitations/{id}', [\App\Http\Controllers\Api\V1\TeamController::class, 'revokeInvitation'])->whereNumber('id')->middleware('permission:manage-accounts');
        Route::put('/team/members/{id}', [\App\Http\Controllers\Api\V1\TeamController::class, 'update'])->whereNumber('id')->middleware('permission:manage-accounts');
        Route::delete('/team/members/{id}', [\App\Http\Controllers\Api\V1\TeamController::class, 'destroy'])->whereNumber('id')->middleware('permission:manage-accounts');

        // Plan, limits and AI credits for the signed-in agency
        Route::get('/billing/usage', [\App\Http\Controllers\Api\V1\BillingController::class, 'usage']);
        Route::get('/billing/credit-history', [\App\Http\Controllers\Api\V1\BillingController::class, 'creditHistory']);

        // Current user
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::post('/auth/logout', [AuthController::class, 'logout']);

        // User & Team Management (Restricted to manage-users permission)
        // Platform-owner only: agency accounts are single tenants, so cross-user
        // management would expose other agencies. Team seats were never multi-user.
        Route::middleware(['platform.admin', 'permission:manage-users'])->prefix('users')->group(function () {
            Route::get('/', [UserController::class, 'index']);
            Route::post('/', [UserController::class, 'store']);
            Route::put('/{id}/role', [UserController::class, 'updateRole']);
            Route::delete('/{id}', [UserController::class, 'destroy']);
        });

        // Platform owner admin panel (SaaS operator only)
        Route::middleware(['platform.admin'])->prefix('platform')->group(function () {
            Route::get('/site-analytics', [\App\Http\Controllers\Api\V1\SiteTrackingController::class, 'summary']);
            Route::get('/overview', [\App\Http\Controllers\Api\V1\PlatformAdminController::class, 'overview']);
            Route::get('/agencies', [\App\Http\Controllers\Api\V1\PlatformAdminController::class, 'agencies']);
            Route::get('/agencies/{id}', [\App\Http\Controllers\Api\V1\PlatformAdminController::class, 'show']);
            Route::put('/agencies/{id}/subscription', [\App\Http\Controllers\Api\V1\PlatformAdminController::class, 'updateSubscription']);
            Route::get('/agencies/{id}/credits', [\App\Http\Controllers\Api\V1\PlatformAdminController::class, 'credits']);
            Route::post('/agencies/{id}/credits', [\App\Http\Controllers\Api\V1\PlatformAdminController::class, 'adjustCredits']);
            Route::post('/agencies/{id}/suspend', [\App\Http\Controllers\Api\V1\PlatformAdminController::class, 'suspend']);
            Route::post('/agencies/{id}/activate', [\App\Http\Controllers\Api\V1\PlatformAdminController::class, 'activate']);
            Route::delete('/agencies/{id}', [\App\Http\Controllers\Api\V1\PlatformAdminController::class, 'destroy']);
            Route::get('/ai/status', [\App\Http\Controllers\Api\V1\PlatformAiChatController::class, 'status']);
            Route::post('/ai/chat', [\App\Http\Controllers\Api\V1\PlatformAiChatController::class, 'chat'])->middleware('throttle:platform-ai-chat');

            // AI Center: two scopes that never mix (platform model vs customer models), plus a
            // read-only usage report by plan and by customer. Same platform.admin group, so an
            // agency account gets a 404 from the endpoint itself.
            Route::get('/ai/configs', [\App\Http\Controllers\Api\V1\PlatformAiConfigController::class, 'index']);
            Route::put('/ai/configs/{provider}', [\App\Http\Controllers\Api\V1\PlatformAiConfigController::class, 'upsert']);
            Route::delete('/ai/configs/{provider}', [\App\Http\Controllers\Api\V1\PlatformAiConfigController::class, 'destroy']);
            Route::post('/ai/configs/{provider}/test', [\App\Http\Controllers\Api\V1\PlatformAiConfigController::class, 'test'])->middleware('throttle:platform-ai-config');
            Route::get('/ai/usage', [\App\Http\Controllers\Api\V1\PlatformAiConfigController::class, 'usage']);

            // The owner's assistant: saved conversations and read-only platform tools.
            // Same platform.admin group, so an agency account gets a 404 from the endpoint itself.
            Route::get('/assistant/status', [\App\Http\Controllers\Api\V1\PlatformAssistantController::class, 'status']);
            Route::get('/assistant/conversations', [\App\Http\Controllers\Api\V1\PlatformAssistantController::class, 'index']);
            Route::post('/assistant/conversations', [\App\Http\Controllers\Api\V1\PlatformAssistantController::class, 'store'])->middleware('throttle:platform-assistant');
            Route::get('/assistant/conversations/{id}', [\App\Http\Controllers\Api\V1\PlatformAssistantController::class, 'show'])->whereNumber('id');
            Route::delete('/assistant/conversations/{id}', [\App\Http\Controllers\Api\V1\PlatformAssistantController::class, 'destroy'])->whereNumber('id');
            Route::post('/assistant/conversations/{id}/messages', [\App\Http\Controllers\Api\V1\PlatformAssistantController::class, 'message'])->whereNumber('id')->middleware('throttle:platform-assistant');
            Route::get('/plans', [\App\Http\Controllers\Api\V1\PlatformPlanController::class, 'index']);
            Route::post('/plans', [\App\Http\Controllers\Api\V1\PlatformPlanController::class, 'store']);
            Route::put('/plans/{id}', [\App\Http\Controllers\Api\V1\PlatformPlanController::class, 'update'])->whereNumber('id');
            Route::delete('/plans/{id}', [\App\Http\Controllers\Api\V1\PlatformPlanController::class, 'destroy'])->whereNumber('id');
            Route::get('/discount-codes', [\App\Http\Controllers\Api\V1\PlatformDiscountController::class, 'index']);
            Route::post('/discount-codes', [\App\Http\Controllers\Api\V1\PlatformDiscountController::class, 'store']);
            Route::put('/discount-codes/{id}', [\App\Http\Controllers\Api\V1\PlatformDiscountController::class, 'update'])->whereNumber('id');
            Route::delete('/discount-codes/{id}', [\App\Http\Controllers\Api\V1\PlatformDiscountController::class, 'destroy'])->whereNumber('id');
            Route::get('/trial-claims', [\App\Http\Controllers\Api\V1\TrialClaimController::class, 'index']);
            Route::post('/trial-claims/{id}/grant', [\App\Http\Controllers\Api\V1\TrialClaimController::class, 'grant'])->whereNumber('id');
            Route::post('/agencies/{id}/grant-trial', [\App\Http\Controllers\Api\V1\TrialClaimController::class, 'grantToAgency'])->whereNumber('id');
            Route::get('/inbox', [\App\Http\Controllers\Api\V1\AdminInboxController::class, 'index']);
            Route::patch('/inbox/{id}', [\App\Http\Controllers\Api\V1\AdminInboxController::class, 'update']);
        });

        // Developer API Settings Center (Restricted to manage-developers permission)
        Route::middleware(['platform.admin', 'permission:manage-developers'])->prefix('admin/developer-configs')->group(function () {
            Route::get('/', [\App\Http\Controllers\Api\V1\DeveloperConfigController::class, 'index']);
            Route::put('/{provider}', [\App\Http\Controllers\Api\V1\DeveloperConfigController::class, 'update']);
            Route::post('/{provider}/test', [\App\Http\Controllers\Api\V1\DeveloperConfigController::class, 'testConnection']);
        });

        // Official Advertising Integrations & Connected Accounts
        Route::prefix('integrations')->group(function () {
            Route::post('/{provider}/credential-discovery', [\App\Http\Controllers\Api\V1\IntegrationController::class, 'discoverCredentialAccounts']);
            Route::get('/oauth/{provider}/redirect', [\App\Http\Controllers\Api\V1\IntegrationController::class, 'getRedirectUrl']);
            Route::get('/{provider}/discovered', [\App\Http\Controllers\Api\V1\IntegrationController::class, 'discoveredAccounts']);
            Route::post('/{provider}/connect', [\App\Http\Controllers\Api\V1\IntegrationController::class, 'connectAccounts']);
        });

        Route::prefix('ad-accounts')->group(function () {
            Route::get('/{id}/canonical-audiences', [\App\Http\Controllers\Api\V1\CanonicalAudienceController::class,'index']);
            Route::get('/{id}/audience-targeting-observations', [\App\Http\Controllers\Api\V1\CanonicalAudienceController::class,'observations']);
            Route::get('/{id}/canonical-creatives', [\App\Http\Controllers\Api\V1\CanonicalCreativeController::class,'index']);
            Route::get('/{id}/canonical-creatives/{creative}/observations', [\App\Http\Controllers\Api\V1\CanonicalCreativeController::class,'observations']);
            Route::get('/{id}/canonical-integrity', [\App\Http\Controllers\Api\V1\CanonicalIntegrityController::class,'show']);
            Route::post('/{id}/conversion-definitions/{definition}/events/{event}/journey', [\App\Http\Controllers\Api\V1\FirstPartyJourneyController::class,'store']);
            Route::post('/{id}/conversion-definitions/{definition}/stored-attribution', [\App\Http\Controllers\Api\V1\FirstPartyJourneyController::class,'attribute']);
            Route::get('/{id}/conversion-definitions/{definition}/events', [\App\Http\Controllers\Api\V1\FirstPartyEventController::class,'index']);
            Route::post('/{id}/conversion-definitions/{definition}/events', [\App\Http\Controllers\Api\V1\FirstPartyEventController::class,'store']);
            Route::get('/{id}/conversion-definitions', [\App\Http\Controllers\Api\V1\ConversionSourceController::class,'index']);
            Route::post('/{id}/conversion-definitions', [\App\Http\Controllers\Api\V1\ConversionSourceController::class,'store']);
            Route::post('/{id}/conversion-definitions/{definition}/daily-import', [\App\Http\Controllers\Api\V1\ConversionSourceController::class,'import']);
            Route::get('/', [\App\Http\Controllers\Api\V1\IntegrationController::class, 'listAccounts']);
            Route::post('/{id}/amazon-reports', [\App\Http\Controllers\Api\V1\AmazonReportController::class, 'submit']);
            Route::get('/{id}/amazon-reports/{job}', [\App\Http\Controllers\Api\V1\AmazonReportController::class, 'status']);
            Route::post('/{id}/microsoft-reports', [\App\Http\Controllers\Api\V1\MicrosoftReportController::class, 'submit']);
            Route::get('/{id}/microsoft-reports/{job}', [\App\Http\Controllers\Api\V1\MicrosoftReportController::class, 'status']);
            Route::get('/{id}/x-delivery-report', [\App\Http\Controllers\Api\V1\IntegrationController::class, 'xDeliveryReport']);
            Route::get('/{id}/apple-delivery-report', [\App\Http\Controllers\Api\V1\IntegrationController::class, 'appleDeliveryReport']);
            Route::delete('/{id}', [\App\Http\Controllers\Api\V1\IntegrationController::class, 'disconnectAccount']);

            // Synchronization endpoints
            Route::post('/{id}/sync', [\App\Http\Controllers\Api\V1\SyncController::class, 'triggerSync']);
            Route::get('/{id}/sync-status', [\App\Http\Controllers\Api\V1\SyncController::class, 'getStatus']);
            Route::get('/{id}/sync-history', [\App\Http\Controllers\Api\V1\SyncController::class, 'getHistory']);
        });

        // Analytics & Reporting Endpoints
        Route::prefix('analytics')->group(function () {
            Route::get('/decision-evidence', [\App\Http\Controllers\Api\V1\DecisionEvidenceController::class,'index']);
            Route::post('/decision-evidence', [\App\Http\Controllers\Api\V1\DecisionEvidenceController::class,'preview']);
            Route::get('/decision-evidence/{id}', [\App\Http\Controllers\Api\V1\DecisionEvidenceController::class,'show'])->whereNumber('id');
            Route::get('/decision-evidence/{id}/question', [\App\Http\Controllers\Api\V1\DecisionEvidenceController::class,'question'])->whereNumber('id');
            Route::post('/decision-evidence/{id}/assist', [\App\Http\Controllers\Api\V1\DecisionEvidenceController::class,'assist'])->whereNumber('id');
            Route::post('/decision-evidence/{id}/custom-scenario', [\App\Http\Controllers\Api\V1\DecisionEvidenceController::class,'custom'])->whereNumber('id');
            Route::post('/decision-evidence/{id}/replay', [\App\Http\Controllers\Api\V1\DecisionEvidenceController::class,'replay'])->whereNumber('id');
            Route::post('/entity-optimization', [\App\Http\Controllers\Api\V1\EntityOptimizationController::class, 'run']);
            Route::get('/optimization-runs', [\App\Http\Controllers\Api\V1\OptimizationRunController::class, 'index']);
            Route::post('/optimization-runs/{id}/custom-leads', [\App\Http\Controllers\Api\V1\OptimizationRunController::class, 'customLead']);
            Route::post('/optimization-runs/{id}/compare', [\App\Http\Controllers\Api\V1\OptimizationRunController::class, 'compare']);
            Route::get('/optimization-runs/{id}/report', [\App\Http\Controllers\Api\V1\OptimizationRunController::class, 'report']);
            Route::get('/optimization-runs/{id}', [\App\Http\Controllers\Api\V1\OptimizationRunController::class, 'show']);
            Route::post('/optimization-runs/{id}/explain', [\App\Http\Controllers\Api\V1\OptimizationRunController::class, 'explain']);
            Route::post('/optimization-runs/{id}/replay', [\App\Http\Controllers\Api\V1\OptimizationRunController::class, 'replay']);
            Route::post('/attribution', [\App\Http\Controllers\Api\V1\AnalyticsDeepController::class, 'attribution']);
            Route::get('/overview', [\App\Http\Controllers\Api\V1\AnalyticsController::class, 'overview']);
            Route::get('/data-coverage', [\App\Http\Controllers\Api\V1\AnalyticsController::class, 'dataCoverage']);
            Route::get('/suggestions', [\App\Http\Controllers\Api\V1\AnalyticsController::class, 'suggestions']);
            Route::get('/campaigns', [\App\Http\Controllers\Api\V1\AnalyticsController::class, 'campaigns']);
            Route::get('/campaigns/{id}', [\App\Http\Controllers\Api\V1\AnalyticsController::class, 'campaignDetails']);
            Route::get('/operations-research', [\App\Http\Controllers\Api\V1\AnalyticsController::class, 'operationsResearch']);
            Route::post('/optimization-backtest', [\App\Http\Controllers\Api\V1\AnalyticsController::class, 'operationsBacktest']);
            Route::post('/optimization-pacing', [\App\Http\Controllers\Api\V1\AnalyticsController::class, 'operationsPacing']);
            Route::get('/audience-matrix', [\App\Http\Controllers\Api\V1\AudienceMatrixController::class, 'show']);
            Route::get('/platform-comparison', [\App\Http\Controllers\Api\V1\PlatformComparisonController::class, 'show']);
            Route::get('/audience-saturation', [\App\Http\Controllers\Api\V1\AudienceSaturationController::class, 'show']);
            Route::get('/audience', [\App\Http\Controllers\Api\V1\AnalyticsDeepController::class, 'audience']);
            Route::get('/data-quality', [\App\Http\Controllers\Api\V1\AnalyticsDeepController::class, 'dataQuality']);
            Route::get('/campaign-health', [\App\Http\Controllers\Api\V1\CampaignHealthController::class, 'show']);
            Route::get('/creative-matrix', [\App\Http\Controllers\Api\V1\CreativeMatrixController::class, 'show']);
            Route::get('/creative-fatigue', [\App\Http\Controllers\Api\V1\CreativeFatigueController::class, 'show']);
            Route::get('/observed-series', [\App\Http\Controllers\Api\V1\ObservedSeriesController::class, 'show']);
            Route::get('/kpis', [\App\Http\Controllers\Api\V1\AnalyticsDeepController::class, 'kpis']);
            Route::get('/forecast', [\App\Http\Controllers\Api\V1\AnalyticsDeepController::class, 'forecast']);
            Route::get('/anomalies', [\App\Http\Controllers\Api\V1\AnalyticsDeepController::class, 'anomalies']);
            Route::get('/diagnostics', [\App\Http\Controllers\Api\V1\AnalyticsDeepController::class, 'diagnostics']);
        });

        // Business profile (per-user inputs for scenarios; never shared across users)
        Route::get('/business-profile', [\App\Http\Controllers\Api\V1\BusinessProfileController::class, 'show']);
        Route::put('/business-profile', [\App\Http\Controllers\Api\V1\BusinessProfileController::class, 'update'])->middleware('permission:manage-accounts');

        // AI model connection (BYOK & custom models). The configured model has one bounded job:
        // it ORDERS the deterministic OR suggestions and attaches fixed server-written notes.
        // No free-text generation endpoints exist by design.
        Route::prefix('ai')->group(function () {
            Route::get('/config', [\App\Http\Controllers\Api\V1\AiController::class, 'getConfig']);
            Route::put('/config/{provider}', [\App\Http\Controllers\Api\V1\AiController::class, 'updateConfig'])->middleware('permission:manage-ai');
            Route::delete('/config/{provider}', [\App\Http\Controllers\Api\V1\AiController::class, 'deleteConfig'])->middleware('permission:manage-ai');
            Route::post('/config/{provider}/test', [\App\Http\Controllers\Api\V1\AiController::class, 'testConnection'])->middleware('permission:manage-ai');
        });

        // Organic social publishing: the provider catalogue, the connected accounts, and the posts.
        // Reads need view-analytics; every write needs manage-accounts. Publishing itself goes
        // through SocialPublishingService, which refuses an unapproved post unless autopublish is on.
        Route::prefix('social')->group(function () {
            Route::get('/connectors', [\App\Http\Controllers\Api\V1\SocialController::class, 'connectors']);
            Route::get('/accounts', [\App\Http\Controllers\Api\V1\SocialController::class, 'accounts']);
            Route::post('/accounts', [\App\Http\Controllers\Api\V1\SocialController::class, 'storeAccount'])->middleware('permission:manage-accounts');
            Route::delete('/accounts/{id}', [\App\Http\Controllers\Api\V1\SocialController::class, 'destroyAccount'])->whereNumber('id')->middleware('permission:manage-accounts');
            Route::put('/accounts/{id}/ai-comments', [\App\Http\Controllers\Api\V1\SocialController::class, 'updateAiComments'])->whereNumber('id')->middleware('permission:manage-accounts');

            Route::get('/analytics', [\App\Http\Controllers\Api\V1\SocialAnalyticsController::class, 'index']);
            Route::get('/comments', [\App\Http\Controllers\Api\V1\SocialCommentController::class, 'index']);
            Route::put('/comments/{id}', [\App\Http\Controllers\Api\V1\SocialCommentController::class, 'decide'])->whereNumber('id')->middleware('permission:manage-accounts');
            Route::post('/comments/{id}/draft', [\App\Http\Controllers\Api\V1\SocialCommentController::class, 'draftReply'])->whereNumber('id')->middleware('permission:manage-accounts');
            Route::put('/comments/{id}/reply', [\App\Http\Controllers\Api\V1\SocialCommentController::class, 'saveReply'])->whereNumber('id')->middleware('permission:manage-accounts');
            Route::post('/comments/{id}/send', [\App\Http\Controllers\Api\V1\SocialCommentController::class, 'sendReply'])->whereNumber('id')->middleware('permission:manage-accounts');
            Route::get('/posts', [\App\Http\Controllers\Api\V1\SocialController::class, 'posts']);
            Route::post('/posts', [\App\Http\Controllers\Api\V1\SocialController::class, 'storePost'])->middleware('permission:manage-accounts');
            Route::get('/posts/{id}', [\App\Http\Controllers\Api\V1\SocialController::class, 'showPost'])->whereNumber('id');
            Route::put('/posts/{id}', [\App\Http\Controllers\Api\V1\SocialController::class, 'updatePost'])->whereNumber('id')->middleware('permission:manage-accounts');
            Route::post('/posts/{id}/approve', [\App\Http\Controllers\Api\V1\SocialController::class, 'approvePost'])->whereNumber('id')->middleware('permission:manage-accounts');
            Route::post('/posts/{id}/publish', [\App\Http\Controllers\Api\V1\SocialController::class, 'publishPost'])->whereNumber('id')->middleware('permission:manage-accounts');
            Route::post('/posts/{id}/media', [\App\Http\Controllers\Api\V1\SocialMediaController::class, 'store'])->whereNumber('id')->middleware('permission:manage-accounts');
            Route::put('/posts/{id}/media/order', [\App\Http\Controllers\Api\V1\SocialMediaController::class, 'reorder'])->whereNumber('id')->middleware('permission:manage-accounts');
            Route::delete('/posts/{id}/media/{index}', [\App\Http\Controllers\Api\V1\SocialMediaController::class, 'destroy'])->whereNumber('id')->whereNumber('index')->middleware('permission:manage-accounts');
        });

        // Looker Studio BI Community Connector Endpoint
        Route::get('/reporting/looker-studio', [\App\Http\Controllers\Api\V1\LookerStudioController::class, 'handle']);
    });
});
