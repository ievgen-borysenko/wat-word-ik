import { FIELDS, type Field, type Profession } from './types';

/*
 * What the two school pages (onderbouw.html, bovenbouw.html) draw their doors with: how a
 * door looks, and the groups by field of work. What a door's state is there comes from
 * route.ts and exam.ts.
 */

/** How a door is drawn: open, one step away (ajar), or not on this route (closed). */
export type DoorState = 'open' | 'ajar' | 'closed';

export interface FieldGroup {
  readonly field: Field;
  readonly professions: readonly Profession[];
}

/**
 * Doors grouped by field, in FIELDS order; inside a group alphabetically by `nameOf`
 * (the shown name in the page language), with the id as a tie-break. Never by level or pay.
 */
export function groupByField(
  professions: readonly Profession[],
  nameOf: (p: Profession) => string,
  locale: string,
): FieldGroup[] {
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  return FIELDS.map((field) => ({
    field,
    professions: professions
      .filter((p) => p.field === field)
      .sort((a, b) => collator.compare(nameOf(a), nameOf(b)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
  })).filter((g) => g.professions.length > 0);
}
