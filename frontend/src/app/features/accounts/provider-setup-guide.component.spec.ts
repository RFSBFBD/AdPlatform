import { tr } from '../../core/i18n/i18n.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProviderSetupGuideComponent } from './provider-setup-guide.component';
import { PROVIDER_GUIDES } from './provider-guides';

// This screen is Arabic-first: assert the copy people actually see.
beforeEach(() => { try { localStorage.setItem('q-lang', 'ar'); } catch { /* no storage */ } });


describe('ProviderSetupGuideComponent', () => {
  let fixture: ComponentFixture<ProviderSetupGuideComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProviderSetupGuideComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(ProviderSetupGuideComponent);
  });

  it('renders the shared guide for a known provider with portal link and sections', () => {
    fixture.componentInstance.providerId = 'meta';
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const details = el.querySelector('details.setup-guide');
    expect(details).not.toBeNull();
    expect(details!.getAttribute('data-guide')).toBe('meta');
    const portal = el.querySelector('a[href]') as HTMLAnchorElement;
    expect(portal.href).toBe(PROVIDER_GUIDES.meta.portalUrl);
    const text = el.textContent || '';
    expect(text).toContain('الخطوات الرسمية');
    expect(text).toContain('ما تحتاجه');
    expect(text).toContain('القيود');
    for (const step of PROVIDER_GUIDES.meta.steps) {
      expect(text).toContain(tr(step));
    }
  });

  it('renders nothing for an unknown provider id', () => {
    fixture.componentInstance.providerId = 'unknown-provider';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('details')).toBeNull();
  });
});
