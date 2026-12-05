import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';

export interface Subscription {
  plan: string;
  status: string;
  trial_ends_at: string | null;
  current_period_end: string | null;
  notes: string | null;
  whatsapp: string | null;
  max_ad_accounts: number | null;
  over_limit: boolean;
  billing_interval?: 'monthly' | 'yearly';
  extra_workspaces?: number;
  credits?: { allowance: number | null; used: number; balance: number | null; unlimited: boolean };
}

export interface Agency {
  id: number;
  name: string;
  email: string;
  role: string | null;
  account_status: string | null;
  created_at: string | null;
  ad_accounts: number;
  subscription: Subscription | null;
}

export interface Overview {
  agencies: number;
  suspended: number;
  by_subscription_status: Record<string, number>;
  by_plan: Record<string, number>;
  connected_ad_accounts: number;
  plans: Record<string, { label: string; max_ad_accounts: number | null }>;
  statuses: string[];
  billing_connected: boolean;
}

export interface SiteAnalytics {
  days: number;
  visitors: number;
  page_views: number;
  funnel: { step: string; visitors: number }[];
  scroll_reach: Record<string, number>;
  clicks: Record<string, { clicks: number; visitors: number }>;
  note: string;
  tracking_enabled: boolean;
  retention_days: number;
}

export interface SubscriptionUpdate {
  plan: string;
  status: string;
  trial_ends_at?: string | null;
  current_period_end?: string | null;
  notes?: string | null;
  billing_interval?: 'monthly' | 'yearly';
  extra_workspaces?: number;
  ai_credits_override?: number | null;
}

export interface AiStatus {
  configured: boolean;
  provider: string | null;
  model: string | null;
}

export interface AiChatMsg {
  role: 'user' | 'assistant';
  content: string;
}

export interface WhatsappSettings {
  provider: 'none' | 'meta' | 'twilio';
  test_mode: boolean;
  meta_phone_number_id: string | null;
  meta_template_name: string | null;
  meta_template_lang: string | null;
  meta_access_token_set: boolean;
  meta_access_token_hint: string | null;
  twilio_account_sid: string | null;
  twilio_auth_token_set: boolean;
  twilio_auth_token_hint: string | null;
  twilio_from: string | null;
  code_ttl_minutes: number;
  updated_at: string | null;
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/platform';

  overview(): Observable<Overview> {
    return this.http.get<{ data: Overview }>(`${this.base}/overview`).pipe(map((r) => r.data));
  }

  siteAnalytics(days = 30): Observable<SiteAnalytics> {
    return this.http
      .get<{ data: SiteAnalytics }>(`${this.base}/site-analytics`, { params: { days: String(days) } })
      .pipe(map((r) => r.data));
  }

  agencies(q = '', status = ''): Observable<Agency[]> {
    const params: Record<string, string> = { per_page: '100' };
    if (q) params['q'] = q;
    if (status) params['subscription_status'] = status;
    return this.http.get<{ data: Agency[] }>(`${this.base}/agencies`, { params }).pipe(map((r) => r.data));
  }

  updateSubscription(id: number, body: SubscriptionUpdate): Observable<Agency> {
    return this.http.put<{ data: Agency }>(`${this.base}/agencies/${id}/subscription`, body).pipe(map((r) => r.data));
  }

  adjustCredits(id: number, delta: number, note: string): Observable<{ balance: number | null }> {
    return this.http.post<{ data: { summary: { balance: number | null } } }>(`${this.base}/agencies/${id}/credits`, { delta, note }).pipe(map((r) => r.data.summary));
  }

  setSuspended(id: number, suspended: boolean): Observable<Agency> {
    return this.http
      .post<{ data: Agency }>(`${this.base}/agencies/${id}/${suspended ? 'suspend' : 'activate'}`, {})
      .pipe(map((r) => r.data));
  }

  aiStatus(): Observable<AiStatus> {
    return this.http.get<{ data: AiStatus }>(`${this.base}/ai/status`).pipe(map((r) => r.data));
  }

  aiChat(message: string, history: AiChatMsg[]): Observable<{ answer: string; tools_used: string[] }> {
    return this.http
      .post<{ data: { answer: string; tools_used: string[] } }>(`${this.base}/ai/chat`, { message, history })
      .pipe(map((r) => r.data));
  }

  saveAiKey(provider: string, apiKey: string, model: string): Observable<unknown> {
    return this.http.put(`/api/v1/ai/config/${provider}`, { api_key: apiKey, model: model || undefined, is_active: true });
  }

  testAiKey(provider: string): Observable<{ message: string; result: { latency_ms?: number } }> {
    return this.http.post<{ message: string; result: { latency_ms?: number } }>(`/api/v1/ai/config/${provider}/test`, {});
  }

  whatsappSettings(): Observable<WhatsappSettings> {
    return this.http.get<{ success: boolean; data: WhatsappSettings }>(`${this.base}/whatsapp-settings`).pipe(map((r) => r.data));
  }

  saveWhatsappSettings(payload: Partial<WhatsappSettings> & { provider: string; test_mode: boolean }): Observable<WhatsappSettings> {
    return this.http.put<{ success: boolean; data: WhatsappSettings }>(`${this.base}/whatsapp-settings`, payload).pipe(map((r) => r.data));
  }

  testWhatsapp(whatsapp: string): Observable<{ message: string; data: { delivery: string; test_code?: string | null } }> {
    return this.http.post<{ message: string; data: { delivery: string; test_code?: string | null } }>(
      `${this.base}/whatsapp-settings/test`,
      { whatsapp }
    );
  }

  inbox(status = ''): Observable<{ data: InboxItem[]; new_count: number }> {
    const params: Record<string, string> = {};
    if (status) params['status'] = status;
    return this.http.get<{ data: InboxItem[]; new_count: number }>(`${this.base}/inbox`, { params });
  }

  markInbox(id: number, status: string): Observable<unknown> {
    return this.http.patch(`${this.base}/inbox/${id}`, { status });
  }
}

export interface InboxItem {
  id: number;
  type: 'feature_suggestion' | 'password_reset_request';
  name: string | null;
  email: string | null;
  message: string;
  status: 'new' | 'read' | 'archived';
  created_at: string;
}
