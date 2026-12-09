import { TestBed } from '@angular/core/testing';
import { I18nService, tr } from '../../core/i18n/i18n.service';
import { PROVIDER_GUIDES } from './provider-guides';

describe('provider guides', () => {
  const all = Object.values(PROVIDER_GUIDES);
  beforeEach(() => { localStorage.clear(); TestBed.inject(I18nService); });
  it('covers core providers and X OAuth 2.0', () => {
    expect(all.map((g) => g.id).sort()).toEqual(['google', 'meta', 'snapchat', 'tiktok', 'x']);
  });
  it('uses only https links on official hosts', () => {
    const ok = ['business-api.tiktok.com', 'developers.facebook.com', 'developers.google.com', 'businesshelp.snapchat.com', 'developers.snap.com', 'docs.x.com', 'developer.x.com'];
    for (const g of all) {
      for (const u of [g.portalUrl, ...g.docs.map((d) => d.url)]) {
        const url = new URL(u);
        expect(url.protocol).toBe('https:');
        expect(ok).toContain(url.hostname);
      }
      expect(g.steps.length).toBeGreaterThan(0);
    }
  });
  it('states the Snapchat reporting limits', () => {
    const l = PROVIDER_GUIDES.snapchat.limits.map((k) => tr(k)).join(' ');
    expect(l).toContain('مستوى الحساب');
    expect(l).toContain('Snap Pixel');
    expect(l).toContain('swipe-ups');
  });
  it('tells TikTok users that Shop keys do not work', () => {
    expect(PROVIDER_GUIDES.tiktok.limits.map((k) => tr(k)).join(' ')).toContain('TikTok Shop');
  });
});
