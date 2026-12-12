import { Routes } from '@angular/router';
import { isAdminApp } from './core/admin-mode';
import { AppShellComponent } from './core/layout/app-shell/app-shell.component';
import { authGuard, externalAdminConsoleGuard, guestGuard, platformAdminGuard, visitorMatch } from './core/guards/auth.guard';

const customerRoutes: Routes = [
  {
    path: 'portal/:token',
    loadComponent: () => import('./features/portal/portal.component').then(m => m.PortalComponent)
  },
  {
    path: 'connect/:token',
    loadComponent: () => import('./features/connect/connect.component').then(m => m.ConnectComponent)
  },
  {
    path: 'accept-invite/:token',
    loadComponent: () => import('./features/team/accept-invite/accept-invite.component').then(m => m.AcceptInviteComponent)
  },
  {
    path: '',
    pathMatch: 'full',
    canMatch: [visitorMatch],
    loadComponent: () => import('./features/landing/landing.component').then(m => m.LandingComponent)
  },
  {
    // The landing page lives at the root URL. /welcome stays only as a
    // redirect so previously shared links keep working.
    path: 'welcome',
    redirectTo: '/',
    pathMatch: 'full'
  },
  {
    path: 'plans',
    loadComponent: () => import('./features/plans/plans.component').then(m => m.PlansComponent)
  },
  {
    // The owner console is its own application. This URL on the client domain only
    // forwards there, so the admin screens never render inside the client shell.
    path: 'admin',
    canActivate: [externalAdminConsoleGuard]
  },
  {
    path: 'privacy',
    loadComponent: () => import('./features/landing/privacy.component').then(m => m.PrivacyComponent)
  },
  {
    path: 'terms',
    loadComponent: () => import('./features/landing/terms.component').then(m => m.TermsComponent)
  },
  {
    path: 'locked',
    loadComponent: () => import('./features/locked/locked.component').then(m => m.LockedComponent)
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/register/register.component').then(m => m.RegisterComponent)
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login.component').then(m => m.LoginComponent)
  },
  {
    path: 'forgot-password',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/forgot-password/forgot-password.component').then(m => m.ForgotPasswordComponent)
  },
  {
    path: 'reset-password',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/reset-password/reset-password.component').then(m => m.ResetPasswordComponent)
  },
  {
    // Where an emailed verification link lands. No guard: the link is opened in a
    // fresh browser, and the code in it is the only credential the page needs.
    path: 'verify-email',
    loadComponent: () => import('./features/auth/verify-email/verify-email.component').then(m => m.VerifyEmailComponent)
  },
  {
    path: 'pending',
    loadComponent: () => import('./features/auth/pending/pending.component').then(m => m.PendingComponent)
  },
  {
    path: 'auth/google',
    loadComponent: () => import('./features/auth/google-callback/google-callback.component').then(m => m.GoogleCallbackComponent)
  },
  {
    path: 'complete-profile',
    loadComponent: () => import('./features/auth/complete-profile/complete-profile.component').then(m => m.CompleteProfileComponent)
  },
  {
    path: '',
    component: AppShellComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'dashboard'
      },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardFeatureComponent)
      },
      {path:'analytics-lab',loadComponent:()=>import('./features/analytics-lab/analytics-lab.component').then(m=>m.AnalyticsLabComponent)},
      {
        path: 'accounts',
        loadComponent: () => import('./features/accounts/accounts.component').then(m => m.AccountsFeatureComponent)
      },
      {
        path: 'clients',
        loadComponent: () => import('./features/clients/clients.component').then(m => m.ClientsComponent)
      },
      {
        path: 'business-profile',
        loadComponent: () => import('./features/business-profile/business-profile.component').then(m => m.BusinessProfileComponent)
      },
      {
        path: 'campaigns',
        loadComponent: () => import('./features/campaigns/campaigns.component').then(m => m.CampaignsFeatureComponent)
      },
      {
        path: 'operations-research',
        loadComponent: () => import('./features/operations-research/operations-research.component').then(m => m.OperationsResearchComponent)
      },
      {
        path: 'ai-center',
        loadComponent: () => import('./features/ai-center/ai-center.component').then(m => m.AiCenterFeatureComponent)
      },
      {
        // Retired as a separate page: developer app setup now lives as Step 1
        // inside the unified Integrations & Connected Accounts page.
        path: 'developer-settings',
        redirectTo: 'accounts'
      },
      {
        path: 'branding',
        loadComponent: () => import('./features/branding/branding.component').then(m => m.BrandingComponent)
      },
      {
        path: 'notifications',
        loadComponent: () => import('./features/notifications/notifications.component').then(m => m.NotificationsComponent)
      },
      {
        path: 'reports',
        loadComponent: () => import('./features/reports/reports.component').then(m => m.ReportsComponent)
      },
      {
        path: 'social',
        loadComponent: () => import('./features/social/organic.component').then(m => m.OrganicPublishingComponent)
      },
      {
        path: 'social/analytics',
        loadComponent: () => import('./features/social/analytics.component').then(m => m.SocialAnalyticsComponent)
      },
      {
        path: 'social/comments',
        loadComponent: () => import('./features/social/comments.component').then(m => m.SocialCommentsComponent)
      },
      {
        path: 'social/new',
        loadComponent: () => import('./features/social/composer.component').then(m => m.SocialComposerComponent)
      },
      {
        path: 'social/posts/:id/media',
        loadComponent: () => import('./features/social/media-preview.component').then(m => m.SocialMediaPreviewComponent)
      },
      {
        path: 'approvals',
        loadComponent: () => import('./features/approvals/approvals.component').then(m => m.ApprovalsComponent)
      },
      {
        path: 'team',
        loadComponent: () => import('./features/team/team.component').then(m => m.TeamFeatureComponent)
      }
    ]
  },
  {
    path: '**',
    redirectTo: 'dashboard'
  }
];

/** Standalone admin console: sign-in and the platform admin page only, nothing customer facing. */
const adminRoutes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login.component').then(m => m.LoginComponent)
  },
  {
    path: 'admin',
    canActivate: [authGuard, platformAdminGuard],
    loadComponent: () => import('./features/admin/admin.component').then(m => m.AdminComponent)
  },
  { path: '', pathMatch: 'full', redirectTo: 'admin' },
  { path: '**', redirectTo: 'admin' }
];

export const routes: Routes = isAdminApp() ? adminRoutes : customerRoutes;
