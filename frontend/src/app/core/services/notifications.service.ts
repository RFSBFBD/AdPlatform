import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';

export interface AlertRow { id: number; client_id: number; client: string; kind: string; period: string; spend: number; cap: number; currency: string; read: boolean; at: string; }

export interface ReportNotice { id: number; client_id: number; client: string; frequency: string; days: number; ready_at: string; }

/** In-app notifications (budget alerts). Nothing is sent outside the platform. */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpClient);
  readonly alerts = signal<AlertRow[]>([]);
  readonly notices = signal<ReportNotice[]>([]);
  readonly loaded = signal(false);
  readonly unread = computed(() => this.alerts().filter((a) => !a.read).length + this.notices().length);

  load(): void {
    this.loadNotices();
    this.http.get<{ data: AlertRow[] }>('/api/v1/alerts').subscribe({
      next: (r) => { this.alerts.set(r.data ?? []); this.loaded.set(true); },
      error: () => { this.alerts.set([]); this.loaded.set(true); },
    });
  }

  loadNotices(): void {
    this.http.get<{ data: ReportNotice[] }>('/api/v1/report-notices').subscribe({ next: (r) => this.notices.set(r.data ?? []), error: () => this.notices.set([]) });
  }

  markSeen(n: ReportNotice): void {
    this.http.post(`/api/v1/report-notices/${n.id}/seen`, {}).subscribe({ next: () => this.notices.update((l) => l.filter((x) => x.id !== n.id)) });
  }

  markRead(a: AlertRow): void {
    this.http.post(`/api/v1/alerts/${a.id}/read`, {}).subscribe({ next: () => this.alerts.update((l) => l.map((x) => (x.id === a.id ? { ...x, read: true } : x))) });
  }
}
