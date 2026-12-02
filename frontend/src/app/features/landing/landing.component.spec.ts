import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LandingComponent } from './landing.component';
import { COPY } from './landing.content';
import { LP_ICONS } from './lp-icons';

describe('LandingComponent', () => {
  function setup() {
    TestBed.configureTestingModule({ imports: [LandingComponent], providers: [provideRouter([])] });
    const f = TestBed.createComponent(LandingComponent);
    f.detectChanges();
    return f;
  }

  it('renders in English first and switches to Arabic right-to-left', () => {
    const f = setup();
    const root = f.nativeElement.querySelector('.page') as HTMLElement;
    expect(root.getAttribute('dir')).toBe('ltr');
    const h1 = f.nativeElement.querySelector('h1') as HTMLElement;
    expect(h1.getAttribute('aria-label')).toBe(COPY.en.heroTitle);
    expect(h1.textContent).toContain('Stop');
    f.componentInstance.toggle();
    f.detectChanges();
    expect(root.getAttribute('dir')).toBe('rtl');
    expect(h1.getAttribute('aria-label')).toBe(COPY.ar.heroTitle);
    expect(h1.textContent).toContain('كفى');
  });

  it('contains no prices in either language', () => {
    const all = JSON.stringify(COPY);
    expect(all).not.toMatch(/\$|EGP|USD|SAR|AED|جنيه|دولار|ريال|per month|\/mo|شهريًا بـ/i);
  });

  it('keeps both languages complete', () => {
    expect(COPY.ar.features.length).toBe(COPY.en.features.length);
    expect(COPY.ar.steps.length).toBe(COPY.en.steps.length);
    expect(COPY.ar.trust.length).toBe(COPY.en.trust.length);
    expect(COPY.ar.problems.length).toBe(COPY.en.problems.length);
    expect(COPY.ar.engineBullets.length).toBe(COPY.en.engineBullets.length);
  });

  it('has an icon for every feature, problem and trust card', () => {
    const keys = [...COPY.en.features, ...COPY.en.problems, ...COPY.en.trust].map((x) => x.icon);
    keys.forEach((k) => expect(Object.keys(LP_ICONS)).toContain(k));
    expect(COPY.ar.features.map((x) => x.icon)).toEqual(COPY.en.features.map((x) => x.icon));
  });

  it('shows the demo button as a WhatsApp link to the owner number', () => {
    const f = setup();
    const a = f.nativeElement.querySelector('a[href^="https://wa.me/"]') as HTMLAnchorElement;
    expect(a).toBeTruthy();
    expect(a.getAttribute('href')).toBe('https://wa.me/201055370118');
    expect(a.textContent).toContain(COPY.en.demo);
  });
});
