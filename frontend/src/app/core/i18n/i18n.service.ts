import { Injectable, effect, signal } from '@angular/core';
import { DICT_AR, DICT_EN } from './dict';
import { EXTRA_AR, EXTRA_EN, registerDict } from './registry';

export type Lang = 'ar' | 'en';

/**
 * Latin words inside an Arabic sentence (EXPECTED, ACTUAL, Meta...) flip the word
 * order around them, because the bidi algorithm re-orders the neutral characters
 * between the two directions. Isolating each Latin run keeps the Arabic sentence
 * in reading order while the Latin token itself still reads left to right.
 */
const LATIN_RUN = /([A-Za-z][A-Za-z0-9._%/+-]*)/g;
function isolateLatinRuns(text: string): string {
  return text.replace(LATIN_RUN, '\u2066$1\u2069');
}

/** Same storage key as the landing and register pages, so the choice is shared everywhere. */
export const LANG_KEY = 'q-lang';

function readLang(): Lang {
  try { return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'ar'; } catch { return 'ar'; }
}

/**
 * Key-based translation. Arabic is the default. RTL is on only while the language is Arabic.
 * Technical terms (Meta, API, ROAS...) are written inside the dictionary strings, in both languages.
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  static instance: I18nService | null = null;
  readonly lang = signal<Lang>(readLang());

  constructor() {
    I18nService.instance = this;
    effect(() => this.apply(this.lang()));
  }

  get dir(): 'rtl' | 'ltr' { return this.lang() === 'ar' ? 'rtl' : 'ltr'; }

  setLang(next: Lang): void {
    try { localStorage.setItem(LANG_KEY, next); } catch { /* storage blocked: keep it for this session */ }
    this.lang.set(next);
  }

  toggle(): void { this.setLang(this.lang() === 'ar' ? 'en' : 'ar'); }

  /** Merge a feature dictionary that ships with a lazy-loaded page, so the initial bundle keeps only the shell strings. */
  addDict(ar: Record<string, string>, en: Record<string, string>): void {
    registerDict(ar, en);
  }

  /** Look up a key. A missing key falls back to the other language, then to the key itself. */
  t(key: string, params?: Record<string, unknown>): string {
    const l = this.lang();
    const primary = l === 'ar' ? DICT_AR : DICT_EN;
    const other = l === 'ar' ? DICT_EN : DICT_AR;
    const extra = l === 'ar' ? EXTRA_AR : EXTRA_EN;
    const extraOther = l === 'ar' ? EXTRA_EN : EXTRA_AR;
    let s = primary[key] ?? extra[key] ?? other[key] ?? extraOther[key] ?? key;
    if (params) for (const [k, v] of Object.entries(params)) s = s.split('{' + k + '}').join(String(v));
    return l === 'ar' ? isolateLatinRuns(s) : s;
  }

  /** English string regardless of the active language: technical/admin screens are English-only. */
  en(key: string, params?: Record<string, unknown>): string {
    let s = DICT_EN[key] ?? EXTRA_EN[key] ?? key;
    if (params) for (const [k, v] of Object.entries(params)) s = s.split('{' + k + '}').join(String(v));
    return s;
  }

  private apply(l: Lang): void {
    if (typeof document === 'undefined') return;
    const el = document.documentElement;
    el.setAttribute('lang', l);
    el.setAttribute('dir', l === 'ar' ? 'rtl' : 'ltr');
  }
}

/** For code outside a component or service (module-level helpers). Not reactive: it reads the language at call time. */
export function tr(key: string, params?: Record<string, unknown>): string {
  return I18nService.instance ? I18nService.instance.t(key, params) : key;
}

/** A record whose values are looked up lazily, so they follow the active language. */
export function lazyLabels<K extends string>(keys: Record<K, string>): Record<K, string> {
  return new Proxy({} as Record<K, string>, {
    get: (_t, p) => (typeof p === 'string' && p in keys ? tr(keys[p as K]) : undefined),
    has: (_t, p) => typeof p === 'string' && p in keys,
    ownKeys: () => Object.keys(keys),
    getOwnPropertyDescriptor: (_t, p) => (typeof p === 'string' && p in keys ? { enumerable: true, configurable: true, value: tr(keys[p as K]) } : undefined),
  });
}
