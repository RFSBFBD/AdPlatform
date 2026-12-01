import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { ClientWorkspaceService } from './client-workspace.service';

describe('ClientWorkspaceService', () => {
  beforeEach(() => { localStorage.clear(); TestBed.configureTestingModule({ providers: [provideHttpClient()] }); });

  it('sends no client header when none is selected', () => {
    const s = TestBed.inject(ClientWorkspaceService);
    expect(s.headerFor('/api/v1/analytics/overview')).toBeNull();
  });

  it('sends the selected client on API calls but not on client, auth or all-clients calls', () => {
    localStorage.setItem('adplatform_client_id', '7');
    const s = TestBed.inject(ClientWorkspaceService);
    expect(s.headerFor('/api/v1/analytics/overview')).toBe('7');
    expect(s.headerFor('/api/v1/ad-accounts')).toBe('7');
    expect(s.headerFor('/api/v1/clients')).toBeNull();
    expect(s.headerFor('/api/v1/auth/me')).toBeNull();
    expect(s.headerFor('/api/v1/ad-accounts?client_id=all')).toBeNull();
    expect(s.headerFor('https://example.com/other')).toBeNull();
  });

  it('ignores a malformed stored value', () => {
    localStorage.setItem('adplatform_client_id', 'abc');
    expect(TestBed.inject(ClientWorkspaceService).selectedId()).toBeNull();
  });
});

describe('portal calls', () => {
  it('never carry a client header', () => {
    localStorage.setItem('adplatform_client_id', '7');
    TestBed.configureTestingModule({ providers: [provideHttpClient()] });
    expect(TestBed.inject(ClientWorkspaceService).headerFor('/api/v1/portal/abc')).toBeNull();
  });
});
