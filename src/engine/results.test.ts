import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PROFESSIONS } from '../data/professions';
import { examRouteOf } from './exam';
import { profilesOf, routeOf, type RouteView } from './route';
import { EXAM_SUBJECTS, SCHOOL_LEVELS, type ExamSubject } from './types';

/*
 * What the admission rules say, pinned: every profession, at every school level, with every
 * profile or none, and at bovenbouw with every set of exam subjects. A change here is a
 * change of a rule or of the data, never of a page. The values were computed before the
 * school pages were rebuilt on the path and the cards.
 */

const SUBJECT_SETS: ReadonlySet<ExamSubject>[] = Array.from(
  { length: 1 << EXAM_SUBJECTS.length },
  (_, mask) => new Set(EXAM_SUBJECTS.filter((_, i) => mask & (1 << i))),
);

const digest = (lines: readonly string[]) => createHash('sha256').update(lines.join('\n')).digest('hex');
const INPUTS = SCHOOL_LEVELS.flatMap((level) => [null, ...profilesOf(level)].map((profile) => ({ level, profile })));
const states = (views: readonly RouteView[]) =>
  (['open', 'detour', 'closed'] as const).map((s) => views.filter((v) => v.state === s).length).join(' ');

describe('the admission results do not change', () => {
  it('onderbouw: every profession, level and profile', () => {
    const lines: string[] = [];
    const counts: Record<string, string> = {};
    for (const { level, profile } of INPUTS) {
      const views = PROFESSIONS.map((p) => routeOf(p, level, profile));
      counts[`${level} ${profile ?? '-'}`] = states(views);
      PROFESSIONS.forEach((p, i) => lines.push(`${p.id} ${level} ${profile ?? '-'} ${JSON.stringify(views[i])}`));
    }
    expect(lines).toHaveLength(36 * 20);
    // Open, with one step more, neither.
    expect(counts).toMatchInlineSnapshot(`
      {
        "bbkb -": "13 7 16",
        "bbkb economie": "13 7 16",
        "bbkb groen": "13 7 16",
        "bbkb techniek": "13 7 16",
        "bbkb zorg": "13 7 16",
        "gltl -": "20 8 8",
        "gltl economie": "20 8 8",
        "gltl groen": "20 8 8",
        "gltl techniek": "20 8 8",
        "gltl zorg": "20 8 8",
        "havo -": "23 10 3",
        "havo cm": "23 5 8",
        "havo em": "27 2 7",
        "havo ng": "27 2 7",
        "havo nt": "28 5 3",
        "vwo -": "26 10 0",
        "vwo cm": "26 2 8",
        "vwo em": "28 1 7",
        "vwo ng": "28 5 3",
        "vwo nt": "33 3 0",
      }
    `);
    expect(digest(lines)).toMatchInlineSnapshot(`"c5c55013676d430df7bd383d25fbd11f8911db24037d995de309542b059e4a5a"`);
  });

  it('bovenbouw: the same, with every set of exam subjects', () => {
    const lines: string[] = [];
    for (const { level, profile } of INPUTS) {
      for (const extras of SUBJECT_SETS) {
        for (const p of PROFESSIONS) lines.push(`${p.id} ${level} ${profile ?? '-'} ${[...extras].join('+')} ${JSON.stringify(examRouteOf(p, level, profile, extras))}`);
      }
    }
    expect(lines).toHaveLength(36 * 20 * 32);
    expect(digest(lines)).toMatchInlineSnapshot(`"998266944dce6efbf13d84bc1b752ff2aa4a3fba453f3fdb9f76443a70389ab9"`);
  });
});
