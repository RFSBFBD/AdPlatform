import { describe, expect, it } from 'vitest';
import { orBackendText, orCheckLabel, orCheckText } from './or-backend';

describe('operations research backend text', () => {
  it('puts a whole English message into Arabic', () => {
    const en = 'Fewer than two channels pass the data-quality gates (spend and revenue present). Nothing was filled in.';
    const ar = orBackendText(en, 'ar');
    expect(ar).toContain('بوابات جودة البيانات');
    expect(ar).not.toContain('Fewer than two channels');
  });

  it('replaces only the English run inside a mixed string and keeps the Arabic tail', () => {
    const mixed = 'Fewer than two channels produced a validated fitted curve. لا تُقدَّم توصية ميزانية بدونه.';
    const ar = orBackendText(mixed, 'ar');
    expect(ar).toContain('أقل من قناتين');
    expect(ar).toContain('لا تُقدَّم توصية ميزانية بدونه.');
    expect(ar).not.toContain('Fewer than two channels');
  });

  it('leaves English untouched when the locale is English', () => {
    const en = 'Fewer than two channels pass the data-quality gates.';
    expect(orBackendText(en, 'en')).toBe(en);
  });

  it('keeps a check label and detail in Arabic for a known id', () => {
    expect(orCheckLabel('data_coverage', 'ar')).toBe('تغطية البيانات');
    expect(orCheckText('data_coverage', 'Every included channel has complete, fresh data.', 'ar')).toContain('بيانات كاملة');
  });

  it('falls back to the original text for a message it does not know', () => {
    const unknown = 'A brand new backend message.';
    expect(orBackendText(unknown, 'ar')).toBe(unknown);
  });
});
