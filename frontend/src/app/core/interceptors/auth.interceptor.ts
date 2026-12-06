import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';
import { ClientWorkspaceService } from '../services/client-workspace.service';
import { I18nService } from '../i18n/i18n.service';
import { catchError, throwError } from 'rxjs';
import { LockService } from '../services/lock.service';
import { Router } from '@angular/router';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const token = authService.token();

  let cloned = req;
  if (token) {
    cloned = req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      }
    });
  } else {
    cloned = req.clone({
      setHeaders: {
        Accept: 'application/json',
      }
    });
  }

  cloned = cloned.clone({ setHeaders: { 'Accept-Language': inject(I18nService).lang() } });

  const clientId = inject(ClientWorkspaceService).headerFor(req.url);
  if (clientId) {
    cloned = cloned.clone({ setHeaders: { 'X-Client-Id': clientId } });
  }

  return next(cloned).pipe(
    catchError((error: HttpErrorResponse) => {
      // The verification calls also run from the waiting page, which holds a pending
      // token and no session; a 401 there must surface as an error, not a sign-out.
      const keepsSession = req.url.includes('/api/v1/auth/login') || req.url.includes('/api/v1/auth/verification/');
      if (error.status === 401 && !keepsSession) {
        authService.logout();
      }

      // A locked account is refused by the API; the screen only explains it.
      const code = String(error.error?.error?.code ?? '');
      if (error.status === 403 && ['TRIAL_EXPIRED', 'SUBSCRIPTION_EXPIRED', 'SUBSCRIPTION_INACTIVE', 'ACCOUNT_SUSPENDED'].includes(code)) {
        inject(LockService).set({
          code,
          message: String(error.error?.error?.message ?? ''),
          whatsapp: String(error.error?.error?.whatsapp ?? 'https://wa.me/201055370118'),
        });
        void inject(Router).navigate(['/locked']);
      }
      return throwError(() => error);
    })
  );
};
