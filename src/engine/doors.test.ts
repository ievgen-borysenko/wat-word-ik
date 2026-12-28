import { describe, expect, it } from 'vitest';
import { PROFESSIONS } from '../data/professions';
import { groupByField } from './doors';
import { FIELDS, type Profession } from './types';

describe('grouping by field', () => {
  const nl = (p: Profession) => (p.short ?? p.name).nl;
  const groups = groupByField(PROFESSIONS, nl, 'nl');

  it('keeps every profession once, in the FIELDS order', () => {
    expect(groups.map((g) => g.field)).toEqual([...FIELDS]);
    const ids = groups.flatMap((g) => g.professions.map((p) => p.id));
    expect(ids.length).toBe(36);
    expect(new Set(ids)).toEqual(new Set(PROFESSIONS.map((p) => p.id)));
  });

  it('orders each group alphabetically by the shown name, in every language', () => {
    for (const [lang, locale] of [['nl', 'nl'], ['en', 'en-GB'], ['ua', 'uk']] as const) {
      const name = (p: Profession) => (p.short ?? p.name)[lang];
      const collator = new Intl.Collator(locale, { sensitivity: 'base' });
      for (const g of groupByField(PROFESSIONS, name, locale)) {
        const names = g.professions.map(name);
        expect(names, `${lang} ${g.field}`).toEqual([...names].sort(collator.compare));
      }
    }
  });

  it('is not ordered by level or by pay', () => {
    // At least one group would change if it were sorted by level or by pay instead.
    const byLevel = groups.some((g) => g.professions.some((p, i) => i > 0 && p.level < g.professions[i - 1]!.level));
    const byPay = groups.some((g) => g.professions.some((p, i) => i > 0 && p.pay < g.professions[i - 1]!.pay));
    expect(byLevel).toBe(true);
    expect(byPay).toBe(true);
  });
});
