import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';

export interface ClientSummary { id: number; name: string; currency: string | null; brand_color: string | null; logo_url: string | null; notes: string | null; account_count: number; }
export interface ClientList { clients: ClientSummary[]; unassigned_accounts: number; }

const KEY = 'adplatform_client_id';

/** The selected client workspace. Every API call carries it, so all pages show that client's accounts only. */
@Injectable({ providedIn: 'root' })
export class ClientWorkspaceService {
  private readonly http = inject(HttpClient);
  readonly selectedId = signal<number | null>(ClientWorkspaceService.stored());
  readonly clients = signal<ClientSummary[]>([]);
  readonly unassigned = signal(0);
  /** True once the client list has been read (successfully or not). */
  readonly ready = signal(false);

  private static stored(): number | null {
    if (typeof localStorage === 'undefined') { return null; }
    const v = localStorage.getItem(KEY);
    return v && /^\d+$/.test(v) ? Number(v) : null;
  }

  load(): void {
    this.http.get<{ success: boolean; data: ClientList }>('/api/v1/clients').subscribe({
      next: (res) => {
        this.ready.set(true);
        if (!res?.success) { return; }
        this.clients.set(res.data.clients);
        this.unassigned.set(res.data.unassigned_accounts);
        const id = this.selectedId();
        if (id !== null && !res.data.clients.some((c) => c.id === id)) { this.setStored(null); }
      },
      error: () => { this.ready.set(true); /* the selector just stays empty */ },
    });
  }

  /** Switch workspace. A reload makes every page refetch under the new scope. */
  select(id: number | null): void {
    this.setStored(id);
    if (typeof window !== 'undefined') { window.location.reload(); }
  }

  private setStored(id: number | null): void {
    this.selectedId.set(id);
    if (typeof localStorage === 'undefined') { return; }
    if (id === null) { localStorage.removeItem(KEY); } else { localStorage.setItem(KEY, String(id)); }
  }

  /** Header value for a request URL, or null when no client applies. */
  headerFor(url: string): string | null {
    const id = this.selectedId();
    if (id === null || !url.includes('/api/v1/') || url.includes('/api/v1/clients') || url.includes('/api/v1/portal/') || url.includes('/api/v1/auth/') || url.includes('client_id=all')) { return null; }
    return String(id);
  }
}
