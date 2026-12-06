import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';

export interface PlanRow {
  key: string;
  label_ar: string;
  label_en: string;
  price_egp: number | null;
  yearly_price_egp: number | null;
  workspaces: number | null;
  seats: number | null;
  platforms: number | null;
  ai_credits: number | null;
  max_ad_accounts: number | null;
  features_ar: string[];
  features_en: string[];
  is_featured: boolean;
}

export interface PlanCatalog {
  plans: PlanRow[];
  annual_months: number;
  extra_workspace_price_egp: number;
  currency: string;
}

export interface DiscountResult {
  valid: boolean;
  code?: string;
  percent: number | null;
  reason: string | null;
  price_egp: number | null;
  final_price_egp: number | null;
}

/** The plan catalogue the owner edits in the admin panel, plus discount-code checks. */
@Injectable({ providedIn: 'root' })
export class PlansService {
  private readonly http = inject(HttpClient);

  readonly catalog = signal<PlanRow[] | null>(null);
  readonly annualMonths = signal(10);
  readonly extraWorkspace = signal(0);
  /** True only after the catalogue request failed, so callers can tell loading from unreachable. */
  readonly failed = signal(false);
  private loaded = false;

  /** Loads once per session; pages fall back to their own copy until this answers. */
  load(force = false): void {
    if (this.loaded && !force) return;
    this.loaded = true;
    this.http.get<{ success: boolean; data: PlanCatalog }>('/api/v1/plans/catalog').subscribe({
      next: (res) => {
        this.catalog.set(res?.data?.plans ?? []);
        this.failed.set(false);
        this.annualMonths.set(res?.data?.annual_months ?? 10);
        this.extraWorkspace.set(res?.data?.extra_workspace_price_egp ?? 0);
      },
      error: () => { this.loaded = false; this.catalog.set(null); this.failed.set(true); },
    });
  }

  checkDiscount(code: string, plan: string): Observable<DiscountResult> {
    return this.http
      .get<{ success: boolean; data: DiscountResult }>(`/api/v1/plans/discount/${encodeURIComponent(code)}`, { params: { plan } })
      .pipe(map((r) => r.data));
  }
}
