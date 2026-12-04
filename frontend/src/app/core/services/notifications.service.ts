import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';

export interface AlertRow { id: number; client_id: number; client: string; kind: string; period: string; spend: number; cap: number; currency: string; read: boolean; at: string; }

/** In-app notifications (budget alerts). Nothing is sent outside the platform. */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpClient);
  readonly alerts = signal<AlertRow[]>([]);
  readonly loaded = signal(false);
  readonly unread = computed(() => this.alerts().filter((a) => !a.read).length);

  load(): void {
    this.http.get<{ data: AlertRow[] }>('/api/v1/alerts').subscribe({
      next: (r) => { this.alerts.set(r.data ?? []); this.loaded.set(true); },
      error: () => { this.alerts.set([]); this.loaded.set(true); },
    });
  }

  markRead(a: AlertRow): void {
    this.http.post(`/api/v1/alerts/${a.id}/read`, {}).subscribe({ next: () => this.alerts.update((l) => l.map((x) => (x.id === a.id ? { ...x, read: true } : x))) });
  }
}
