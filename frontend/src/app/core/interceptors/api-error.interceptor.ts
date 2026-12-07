import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { I18nService } from '../i18n/i18n.service';
import { apiErrorAr } from '../i18n/api-errors';

/**
 * The API answers with a stable error code plus an English message. In Arabic the
 * code is translated here, once, so every screen shows Arabic without each feature
 * keeping its own copy of the messages. An unknown code keeps the backend message.
 */
export const apiErrorInterceptor: HttpInterceptorFn = (req, next) => {
  const i18n = inject(I18nService);
  return next(req).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.error && typeof err.error === 'object') {
        const body = err.error as { code?: string; message?: string; error?: { code?: string; message?: string } };
        const code = body.code ?? body.error?.code;
        const ar = i18n.lang() === 'ar' ? apiErrorAr(code) : undefined;
        if (ar) {
          body.message = ar;
          if (body.error && typeof body.error === 'object') body.error.message = ar;
        }
      }
      return throwError(() => err);
    }),
  );
};
