import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';

export interface CreditSummary { period: string; resets_at: string; unlimited: boolean; allowance: number | null; adjustments: number; used: number; balance: number | null; }
export interface Usage {
  plan: string; label: string; status: string | null; billing_interval: 'monthly' | 'yearly'; price_egp: number | null;
  annual_months: number; extra_workspace_price_egp: number; unlimited_owner: boolean;
  workspaces: { used: number; limit: number | null; extra: number };
  platforms: { used: number; limit: number | null; connected: string[] };
  seats: { limit: number | null; used?: number; enforced: boolean };
  ai_credits: CreditSummary;
}
export interface CreditEntry { id: number; period: string; kind: 'debit' | 'refund' | 'adjustment'; delta: number; action: string | null; note: string | null; created_at: string; }

/** Plan limits and AI credits of the signed-in agency. Numbers come from the server, which also enforces them. */
@Injectable({ providedIn: 'root' })
export class BillingService {
  private readonly http = inject(HttpClient);
  readonly usage = signal<Usage | null>(null);
  readonly history = signal<CreditEntry[]>([]);

  refresh(): void {
    this.http.get<{ data: Usage }>('/api/v1/billing/usage').subscribe({ next: (r) => this.usage.set(r.data), error: () => this.usage.set(null) });
  }

  loadHistory(): void {
    this.http.get<{ data: CreditEntry[] }>('/api/v1/billing/credit-history?per_page=25').subscribe({ next: (r) => this.history.set(r.data), error: () => this.history.set([]) });
  }
}
