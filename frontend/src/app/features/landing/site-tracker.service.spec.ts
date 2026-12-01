import { SiteTrackerService } from './site-tracker.service';

describe('SiteTrackerService', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    localStorage.clear();
    fetchMock = vi.fn().mockResolvedValue({});
    (globalThis as any).fetch = fetchMock;
  });

  it('sends nothing and stores no id before consent or after a refusal', () => {
    const t = new SiteTrackerService();
    t.start();
    t.click('signin_hero');
    t.setConsent('no');
    t.click('signin_hero');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(localStorage.getItem('ap_visitor_id')).toBeNull();
  });

  it('after consent sends an anonymous event with only whitelisted fields', () => {
    const t = new SiteTrackerService();
    t.setConsent('yes');
    t.click('signin_hero');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(Object.keys(body.events[0]).sort()).toEqual(['event', 'lang', 'page', 'target', 'visitor_id']);
  });
});
