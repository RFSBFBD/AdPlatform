import { Injectable } from '@angular/core';

export type TrackTarget = 'signin_nav' | 'signin_hero' | 'signin_final' | 'demo_hero' | 'demo_final' | 'lang_toggle';
type Consent = 'yes' | 'no' | null;

const CONSENT_KEY = 'ap_track_consent';
const VISITOR_KEY = 'ap_visitor_id';
const ENDPOINT = '/api/v1/track';

/**
 * First-party, anonymous, opt-in landing analytics. Nothing is stored or sent until the visitor
 * accepts. The only identifier is a random id kept in this browser. No IP, no text, no form data.
 */
@Injectable({ providedIn: 'root' })
export class SiteTrackerService {
  private sent = new Set<number>();
  private scrollBound = false;
  private lang = 'en';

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
      fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => undefined);
    } catch { /* tracking must never break the page */ }
  }

  setLang(lang: string): void {
    this.lang = lang === 'ar' ? 'ar' : 'en';
  }

  start(): void {
    if (this.consent() !== 'yes') return;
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
