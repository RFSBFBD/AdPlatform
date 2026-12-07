import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TeamFeatureComponent } from './team.component';

// This screen is Arabic-first: assert the copy people actually see.
beforeEach(() => { try { localStorage.setItem('q-lang', 'ar'); } catch { /* no storage */ } });


const TEAM = {
  success: true,
  data: {
    owner: { id: 1, name: 'Owner', email: 'o@x.com' },
    members: [{ id: 2, name: 'Sara', email: 's@x.com', status: 'active', role: 'Analyst', client_ids: [] }],
    invitations: [{ id: 5, email: 'new@x.com', name: null, role: 'Viewer', client_ids: [], expires_at: '2026-12-11T00:00:00Z' }],
    roles: ['Agency', 'Analyst', 'Viewer'],
    seats: { limit: 5, used: 3 },
  },
};

describe('TeamFeatureComponent', () => {
  let http: HttpTestingController;
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TeamFeatureComponent], providers: [provideHttpClient(), provideHttpClientTesting()] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  function open() {
    const f = TestBed.createComponent(TeamFeatureComponent);
    f.detectChanges();
    http.match(r => r.url.endsWith('/api/v1/clients')).forEach(r => r.flush({ success: true, data: { clients: [], unassigned_accounts: 0 } }));
    http.expectOne('/api/v1/team').flush(TEAM);
    f.detectChanges();
    return f;
  }

  it('shows seats, members and waiting invitations', () => {
    const el: HTMLElement = open().nativeElement;
    expect(el.querySelector('[data-test=seats]')?.textContent).toContain('3 من 5');
    expect(el.querySelectorAll('[data-test=member]').length).toBe(1);
    expect(el.querySelectorAll('[data-test=invitation]').length).toBe(1);
  });

  it('creates an invitation and shows the one-time link', () => {
    const f = open();
    f.componentInstance.email = 'x@y.com';
    f.componentInstance.invite();
    const r = http.expectOne('/api/v1/team/invitations');
    expect(r.request.body.email).toBe('x@y.com');
    r.flush({ success: true, data: { path: '/accept-invite/abc', email: 'x@y.com' } });
    http.expectOne('/api/v1/team').flush(TEAM);
    f.detectChanges();
    expect(f.nativeElement.querySelector('[data-test=invite-link]')?.textContent).toContain('/accept-invite/abc');
  });

  it('shows an owner-only message for a team member', () => {
    const f = TestBed.createComponent(TeamFeatureComponent);
    f.detectChanges();
    http.match(r => r.url.endsWith('/api/v1/clients')).forEach(r => r.flush({ success: true, data: { clients: [], unassigned_accounts: 0 } }));
    http.expectOne('/api/v1/team').flush({ success: false }, { status: 403, statusText: 'Forbidden' });
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('مالك الوكالة فقط');
  });
});
