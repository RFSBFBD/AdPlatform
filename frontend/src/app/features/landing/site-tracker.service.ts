import { Injectable } from '@angular/core';
import { apiUrl, loadApiBase } from '../../core/interceptors/api-base';

export type TrackTarget = 'signin_nav' | 'signin_hero' | 'signin_final' | 'demo_hero' | 'demo_final' | 'lang_toggle';
type Consent = 'yes' | 'no' | null;

const CONSENT_KEY = 'ap_track_consent';
const VISITOR_KEY = 'ap_visitor_id';
const ENDPOINT = '/api/v1/track';
const CONFIG_ENDPOINT = '/api/v1/site-config';

/**
 * First-party, opt-in, pseudonymous landing analytics, OFF unless the server says it is enabled.
 * Nothing is stored or sent until the visitor accepts. The identifier is a random id kept in this
 * browser: it is pseudonymous (it can single out one browser), not anonymous. No text or form data.
 * The visitor can withdraw at any time, which deletes the id and the events stored under it.
 */
@Injectable({ providedIn: 'root' })
export class SiteTrackerService {
  private sent = new Set<number>();
  private scrollBound = false;
  private lang = 'en';
  private enabled: Promise<boolean> | null = null;

  /** True only when the server has tracking switched on. Any failure means off. */
  isEnabled(): Promise<boolean> {
    if (!this.enabled) {
      this.enabled = (async () => {
        // The API lives on its own host: resolve it from /app-config.json first when the
        // runtime base has not been loaded yet, otherwise the request hits the SPA host and
        // returns HTML instead of JSON.
        if (apiUrl(CONFIG_ENDPOINT) === CONFIG_ENDPOINT) await loadApiBase();
        const r = await fetch(apiUrl(CONFIG_ENDPOINT));
        if (!r.ok) return false;
        const j = await r.json();
        return j?.data?.tracking_enabled === true;
      })().catch(() => false);
    }
    return this.enabled;
  }

  /** Withdraw: stop tracking, forget this browser's id and ask the server to delete its events. */
  withdraw(): void {
    let id: string | null = null;
    try { id = localStorage.getItem(VISITOR_KEY); } catch { /* ignore */ }
    this.setConsent('no');
    if (id) {
      try {
        fetch(`${apiUrl(ENDPOINT)}/${encodeURIComponent(id)}`, { method: 'DELETE', keepalive: true }).catch(() => undefined);
      } catch { /* ignore */ }
    }
  }

  /** Re-allow later from the privacy page. */
  allow(): void {
    this.setConsent('yes');
  }

  consent(): Consent {
    try {
      const v = localStorage.getItem(CONSENT_KEY);
      return v === 'yes' || v === 'no' ? v : null;
    } catch {
      return null;
    }
  }

  setConsent(value: 'yes' | 'no'): void {
    try {
      localStorage.setItem(CONSENT_KEY, value);
      if (value === 'no') localStorage.removeItem(VISITOR_KEY);
      this.sent.clear();
    } catch { /* storage blocked: stay off */ }
  }

  private visitorId(): string | null {
    try {
      let id = localStorage.getItem(VISITOR_KEY);
      if (!id) {
        id = (crypto as Crypto).randomUUID();
        localStorage.setItem(VISITOR_KEY, id);
      }
      return id;
    } catch {
      return null;
    }
  }

  private send(event: 'page_view' | 'scroll' | 'click', extra: { target?: TrackTarget; depth?: number }): void {
    if (this.consent() !== 'yes') return;
    const visitor_id = this.visitorId();
    if (!visitor_id) return;
    const body = JSON.stringify({ events: [{ visitor_id, event, page: 'welcome', lang: this.lang, ...extra }] });
    try {
      fetch(apiUrl(ENDPOINT), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => undefined);
    } catch { /* tracking must never break the page */ }
  }

  setLang(lang: string): void {
    this.lang = lang === 'ar' ? 'ar' : 'en';
  }

  async start(): Promise<void> {
    if (this.consent() !== 'yes' || !(await this.isEnabled())) return;
    this.send('page_view', {});
    this.bindScroll();
  }

  click(target: TrackTarget): void {
    this.send('click', { target });
  }

  private bindScroll(): void {
    if (this.scrollBound || typeof window === 'undefined') return;
    this.scrollBound = true;
    const onScroll = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const pct = max <= 0 ? 100 : Math.round((window.scrollY / max) * 100);
      for (const d of [25, 50, 75, 100]) {
        if (pct >= d && !this.sent.has(d)) {
          this.sent.add(d);
          this.send('scroll', { depth: d });
        }
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }
}
