import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { isAdminApp } from '../admin-mode';

/** The owner console runs as its own application on its own host. */
export const ADMIN_CONSOLE_URL = 'https://qarrarat-admin.pages.dev';

export const authGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isAuthenticated()) {
    return true;
  }

  router.navigate(['/login']);
  return false;
};

export const guestGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!authService.isAuthenticated()) {
    return true;
  }

  // The owner console has no client dashboard: a signed-in account that is not the
  // platform owner stays on the sign-in screen instead of looping through URLs that
  // do not exist there.
  if (isAdminApp()) {
    if (authService.isPlatformAdmin()) {
      router.navigate(['/admin']);
      return false;
    }

    return true;
  }

  router.navigate(['/dashboard']);
  return false;
};

export const permissionGuard = (permission: string): CanActivateFn => {
  return () => {
    const authService = inject(AuthService);
    const router = inject(Router);

    if (authService.hasPermission(permission)) {
      return true;
    }

    router.navigate(['/dashboard']);
    return false;
  };
};

export const platformAdminGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isPlatformAdmin()) {
    return true;
  }

  // On the owner console the client dashboard does not exist, so a visitor who is
  // not the platform owner goes to the console's own sign-in.
  router.navigate([isAdminApp() ? '/login' : '/dashboard']);
  return false;
};

/**
 * The owner console is a separate application: this URL on the client domain only
 * forwards there, so no admin screen ever renders inside the client shell.
 */
export const externalAdminConsoleGuard: CanActivateFn = () => {
  if (typeof window !== 'undefined') {
    window.location.replace(`${ADMIN_CONSOLE_URL}/admin`);
  }

  return false;
};

/** Root URL: visitors who are not signed in see the landing page; signed-in users fall through to the app. */
export const visitorMatch: CanMatchFn = () => !inject(AuthService).isAuthenticated();
