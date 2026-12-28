import { describe, expect, it } from 'vitest';
import { LANGS } from '../engine/types';
import { HTML_LANG, MESSAGES, PLURAL_KEYS, detectLang, t, tp } from './index';

describe('i18n', () => {
  it('every language has the same keys, all non-empty, with the same placeholders', () => {
    // `.few` / `.many` plural forms exist only where the language needs them (Ukrainian).
    const base = (l: (typeof LANGS)[number]) =>
      Object.keys(MESSAGES[l]).filter((k) => !/\.(few|many)$/.test(k)).sort();
    const keys = base('en');
    for (const lang of LANGS) {
      expect(base(lang), lang).toEqual(keys);
      for (const k of Object.keys(MESSAGES[lang])) {
        const v = (MESSAGES[lang] as Record<string, string>)[k]!;
        const ref = (MESSAGES.en as Record<string, string>)[k.replace(/\.(few|many)$/, '.other')]!;
        expect(v.trim().length, `${lang}.${k}`).toBeGreaterThan(0);
        const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
        expect(ph(v), `${lang}.${k}`).toEqual(ph(ref));
      }
    }
  });

  it('every plural string has exactly the CLDR categories of its language', () => {
    for (const lang of LANGS) {
      const categories = new Intl.PluralRules(HTML_LANG[lang]).resolvedOptions().pluralCategories;
      expect(categories.length, lang).toBeGreaterThan(1);
      for (const k of PLURAL_KEYS) {
        const present = Object.keys(MESSAGES[lang])
          .filter((key) => key.startsWith(`${k}.`))
          .map((key) => key.slice(k.length + 1))
          .sort();
        expect(present, `${lang} ${k}`).toEqual([...categories].sort());
      }
    }
  });

  it('picks plural forms', () => {
    expect(tp('en', 'path.steps', 1)).toBe('1 step');
    expect(tp('en', 'path.steps', 3)).toBe('3 steps');
    expect(tp('nl', 'path.steps', 1)).toBe('1 stap');
    expect(tp('nl', 'path.steps', 2)).toBe('2 stappen');
    expect(tp('ua', 'path.steps', 1)).toBe('1 крок');
    expect(tp('ua', 'path.steps', 3)).toBe('3 кроки');
    expect(tp('ua', 'path.steps', 5)).toBe('5 кроків');
    expect(tp('ua', 'path.steps', 11)).toBe('11 кроків');
    expect(tp('ua', 'path.steps', 21)).toBe('21 крок');
    expect(tp('nl', 'school.extras', 1)).toBe('1 vak erbij');
    expect(tp('ua', 'school.extras', 5)).toBe('ще 5 предметів');
  });

  it('fills placeholders', () => {
    expect(t('en', 'cards.andMore', { list: 'Cook, Baker', n: 3 })).toBe('Cook, Baker and 3 more');
  });

  it('detects the language from the browser list', () => {
    expect(detectLang(['uk-UA', 'en'])).toBe('ua');
    expect(detectLang(['ru'])).toBe('ua');
    expect(detectLang(['nl-NL'])).toBe('nl');
    expect(detectLang(['de-DE', 'nl'])).toBe('nl');
    expect(detectLang(['en-US', 'nl'])).toBe('en');
    expect(detectLang(['fr'])).toBe('en');
    expect(detectLang(undefined)).toBe('en');
  });
});
