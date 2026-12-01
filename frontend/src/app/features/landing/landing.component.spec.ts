import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LandingComponent } from './landing.component';
import { COPY } from './landing.content';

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
    expect(f.nativeElement.textContent).toContain(COPY.en.heroTitle);
    f.componentInstance.toggle();
    f.detectChanges();
    expect(root.getAttribute('dir')).toBe('rtl');
    expect(f.nativeElement.textContent).toContain(COPY.ar.heroTitle);
  });

  it('contains no prices in either language', () => {
    const all = JSON.stringify(COPY);
    expect(all).not.toMatch(/\$|EGP|USD|SAR|AED|جنيه|دولار|ريال|per month|\/mo|شهريًا بـ/i);
  });

  it('keeps both languages complete', () => {
    expect(COPY.ar.features.length).toBe(COPY.en.features.length);
    expect(COPY.ar.steps.length).toBe(COPY.en.steps.length);
    expect(COPY.ar.trust.length).toBe(COPY.en.trust.length);
  });
});
