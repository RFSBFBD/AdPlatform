import { SiteTrackerService } from './site-tracker.service';

describe('SiteTrackerService', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  const cfg = (on: boolean) => ({ ok: true, json: async () => ({ data: { tracking_enabled: on } }) });
  beforeEach(() => {
    localStorage.clear();
    fetchMock = vi.fn((url: string) => Promise.resolve(url.includes('site-config') ? cfg(false) : {}));
    (globalThis as any).fetch = fetchMock;
  });

  it('is off when the server says off, even after consent: nothing is posted', async () => {
    const t = new SiteTrackerService();
    t.setConsent('yes');
    await t.start();
    expect(await t.isEnabled()).toBe(false);
    expect(fetchMock.mock.calls.filter((c) => String(c[0]).endsWith('/track')).length).toBe(0);
  });

  it('is off when the config request fails', async () => {
    (globalThis as any).fetch = vi.fn().mockRejectedValue(new Error('x'));
    expect(await new SiteTrackerService().isEnabled()).toBe(false);
  });

  it('sends nothing and stores no id before consent or after a refusal', () => {
    const t = new SiteTrackerService();
    t.click('signin_hero');
    t.setConsent('no');
    t.click('signin_hero');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(localStorage.getItem('ap_visitor_id')).toBeNull();
  });

  it('after consent sends an event with only whitelisted fields', () => {
    const t = new SiteTrackerService();
    t.setConsent('yes');
    t.click('signin_hero');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(Object.keys(body.events[0]).sort()).toEqual(['event', 'lang', 'page', 'target', 'visitor_id']);
  });

  it('withdrawal deletes the id locally and asks the server to delete its events', () => {
    const t = new SiteTrackerService();
    t.setConsent('yes');
    t.click('signin_hero');
    const id = localStorage.getItem('ap_visitor_id');
    expect(id).toBeTruthy();
    t.withdraw();
    expect(localStorage.getItem('ap_visitor_id')).toBeNull();
    expect(t.consent()).toBe('no');
    const del = fetchMock.mock.calls.find((c) => c[1]?.method === 'DELETE');
    expect(String(del?.[0])).toContain(`/api/v1/track/${id}`);
  });
});
