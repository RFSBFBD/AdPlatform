import { TestBed } from '@angular/core/testing';
import { I18nService } from './i18n.service';
import { DICT_AR, DICT_EN } from './dict';

describe('I18nService', () => {
  beforeEach(() => { localStorage.clear(); TestBed.configureTestingModule({}); });

  it('defaults to Arabic with rtl and persists the choice in q-lang', () => {
    const s = TestBed.inject(I18nService);
    TestBed.flushEffects();
    expect(s.lang()).toBe('ar');
    expect(document.documentElement.getAttribute('dir')).toBe('rtl');
    s.setLang('en');
    TestBed.flushEffects();
    expect(localStorage.getItem('q-lang')).toBe('en');
    expect(document.documentElement.getAttribute('dir')).toBe('ltr');
    expect(document.documentElement.getAttribute('lang')).toBe('en');
  });

  it('translates with params and falls back to the key', () => {
    const s = TestBed.inject(I18nService);
    expect(s.t('lang.switch')).toBe('English');
    expect(s.t('no.such.key')).toBe('no.such.key');
  });

  it('has the same keys in Arabic and English', () => {
    expect(Object.keys(DICT_AR).sort()).toEqual(Object.keys(DICT_EN).sort());
  });
});
