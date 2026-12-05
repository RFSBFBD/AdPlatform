import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { AuthService } from './auth.service';

/** What happened to a code we asked the backend to send. `test_code` is only present while the sender is in test mode. */
export interface CodeDelivery {
  channel: 'email';
  destination: string;
  delivery: 'sent' | 'test' | 'manual' | 'failed';
  provider?: string | null;
  expires_in: number;
  resend_in: number;
  test_code?: string | null;
  error?: string | null;
}

/** Reads the human message out of an API error without inventing one. */
export function apiErrorMessage(err: unknown, fallback: string): string {
  const e = err as { error?: { error?: { message?: string }; message?: string } };
  return e?.error?.error?.message || e?.error?.message || fallback;
}

/** One-time codes: a WhatsApp code proves the number, an email code proves the mailbox after a Google sign-up. */
@Injectable({ providedIn: 'root' })
export class VerificationService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  /**
   * The code calls run on the waiting page too, where the only credential is the
   * limited pending token. Sending them without it made every attempt a 401, and a
   * 401 signs the visitor out, so the page bounced to /login instead of showing the
   * error under the field.
   */
  private headers(): HttpHeaders {
    const token = this.auth.readPendingToken() || this.auth.token();
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  sendEmailCode(): Observable<CodeDelivery> {
    return this.http
      .post<{ success: boolean; data: CodeDelivery }>('/api/v1/auth/verification/email/send', {}, { headers: this.headers() })
      .pipe(map((r) => r.data));
  }

  verifyEmailCode(code: string): Observable<boolean> {
    return this.http
      .post<{ success: boolean; data: { email_verified: boolean } }>(
        '/api/v1/auth/verification/email/verify',
        { code },
        { headers: this.headers() },
      )
      .pipe(map((r) => !!r.data?.email_verified));
  }
}
