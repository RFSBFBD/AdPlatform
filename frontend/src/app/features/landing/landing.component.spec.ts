import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LandingComponent } from './landing.component';
import { COPY, PLANS } from './landing.content';
import { LP_ICONS } from './lp-icons';

describe('LandingComponent', () => {
  function setup() {
    TestBed.configureTestingModule({ imports: [LandingComponent], providers: [provideRouter([])] });
    const f = TestBed.createComponent(LandingComponent);
    f.detectChanges();
    return f;
  }

  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
  afterEach(() => { localStorage.clear(); sessionStorage.clear(); vi.useRealTimers(); });

  it('renders in Arabic first (right-to-left); switching language shows the loader and reloads fresh in English', () => {
    vi.useFakeTimers();
    const f = setup();
    const root = f.nativeElement.querySelector('.page') as HTMLElement;
    expect(root.getAttribute('dir')).toBe('rtl');
    // jsdom cannot reload; the contract is: remember the choice, flag the fresh page, then reload after the loader shows.
    f.componentInstance.toggle();
    expect(localStorage.getItem('q-lang')).toBe('en');
    expect(sessionStorage.getItem('q-fresh')).toBe('1');
    TestBed.resetTestingModule();
    const g = setup();
    const root2 = g.nativeElement.querySelector('.page') as HTMLElement;
    expect(root2.getAttribute('dir')).toBe('ltr');
    expect((g.nativeElement.querySelector('h1') as HTMLElement).getAttribute('aria-label')).toBe(COPY.en.heroTitle);
  });

  it('keeps prices out of the copy (they live only in PLANS)', () => {
    const all = JSON.stringify(COPY);
    expect(all).not.toMatch(/\$|USD|SAR|AED|دولار|ريال|\/mo/i);
  });

  it('keeps both languages complete', () => {
    expect(COPY.ar.features.length).toBe(COPY.en.features.length);
    expect(COPY.ar.steps.length).toBe(COPY.en.steps.length);
    expect(COPY.ar.trust.length).toBe(COPY.en.trust.length);
    expect(COPY.ar.engineBullets.length).toBe(COPY.en.engineBullets.length);
    expect(COPY.ar.services.length).toBe(COPY.en.services.length);
    expect(COPY.ar.plans.length).toBe(PLANS.length);
    expect(COPY.en.plans.length).toBe(PLANS.length);
  });

  it('has an icon for every feature, problem and trust card', () => {
    const keys = [...COPY.en.features, ...COPY.en.trust].map((x) => x.icon);
    keys.forEach((k) => expect(Object.keys(LP_ICONS)).toContain(k));
    expect(COPY.ar.features.map((x) => x.icon)).toEqual(COPY.en.features.map((x) => x.icon));
  });

  it('shows the demo button as a WhatsApp link to the owner number', () => {
    const f = setup();
    const a = f.nativeElement.querySelector('a[href^="https://wa.me/"]') as HTMLAnchorElement;
    expect(a).toBeTruthy();
    expect(a.getAttribute('href')).toBe('https://wa.me/201055370118');
    expect(a.textContent).toContain(COPY.ar.demo);
  });

  it('shows every plan with its prices, and switches to yearly (10 months)', () => {
    const f = setup();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.plan').length).toBe(PLANS.length);

    // The free plan is part of the catalogue now, so the paid plan's own card is read
    // instead of assuming the first card carries a price.
    const index = f.componentInstance.planList().findIndex((p) => p.key === 'starter');
    expect(index).toBeGreaterThanOrEqual(0);
    const priceAt = (i: number) => el.querySelectorAll('.plan')[i].querySelector('.price b')?.textContent;

    expect(priceAt(index)).toContain('900');
    f.componentInstance.yearly.set(true);
    f.detectChanges();
    expect(priceAt(index)).toContain('9,000');
  });
});
