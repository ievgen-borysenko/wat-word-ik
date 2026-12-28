import { describe, expect, it } from 'vitest';
import { PROFESSIONS, PROFESSION_BY_ID } from '../data/professions';
import { cellRuleOf, examRouteOf } from './exam';
import { admissionAt, isVmbo, profilesOf, routeOf, type RouteView } from './route';
import { EXAM_SUBJECTS, HAVO_VWO_PROFILES, SCHOOL_LEVELS, type ExamSubject, type SchoolLevel, type SchoolProfile } from './types';
import { wayChange, wayOf, type Way } from './way';

const SETS: (ReadonlySet<ExamSubject> | null)[] = [
  null,
  ...Array.from({ length: 1 << EXAM_SUBJECTS.length }, (_, mask) => new Set(EXAM_SUBJECTS.filter((_, i) => mask & (1 << i)))),
];

/** Every way there is: `extras` null is the onderbouw page. */
function* everyWay(): Generator<{ where: string; level: SchoolLevel; bovenbouw: boolean; way: Way; view: RouteView }> {
  for (const extras of SETS) {
    for (const level of SCHOOL_LEVELS) {
      for (const profile of [null, ...profilesOf(level)]) {
        for (const p of PROFESSIONS) {
          yield {
            where: `${p.id} ${level} ${profile ?? '-'} ${extras ? `[${[...extras].join('+')}]` : 'onderbouw'}`,
            level,
            bovenbouw: extras !== null,
            way: wayOf(p, level, profile, extras),
            view: extras ? examRouteOf(p, level, profile, extras) : routeOf(p, level, profile),
          };
        }
      }
    }
  }
}

const byId = (id: string) => PROFESSION_BY_ID.get(id)!;
const way = (id: string, level: SchoolLevel, profile: SchoolProfile | null = null, ...extras: ExamSubject[]) => wayOf(byId(id), level, profile, new Set(extras));
const early = (id: string, level: SchoolLevel, profile: SchoolProfile | null = null) => wayOf(byId(id), level, profile, null);

describe('the way against the admission results, for every profession, level, profile and set of subjects', () => {
  it('fits exactly when the profession is open, and then no step is left; else at least one', () => {
    let n = 0;
    for (const { where, way, view } of everyWay()) {
      n++;
      if (way.fits !== (view.state === 'open') || (way.left === 0) !== way.fits) expect.fail(`${where}: ${JSON.stringify(way)}`);
    }
    expect(n).toBe(33 * 20 * 36);
  });

  it('one step more is one step here, or the choice of a profile and that step', () => {
    for (const { where, way, view, bovenbouw } of everyWay()) {
      if (view.state !== 'detour') continue;
      expect(way.left, where).toBe((view.profiles === null ? 0 : 1) + (view.steps.length > 0 ? 1 : 0));
      const schools = view.steps.flatMap((s) => (s.kind === 'subject' ? [] : [s.kind]));
      expect(way.schools, where).toEqual(schools.length > 0 ? [schools] : []);
      const subjects = view.steps.flatMap((s) => (s.kind === 'subject' ? [s.subject] : []));
      // The onderbouw result names one subject of a choice, the way all of them.
      if (view.profiles === null && !bovenbouw && subjects.length > 0) expect([way.subjects.length, way.subjects[0]], where).toEqual([1, expect.arrayContaining(subjects)]);
      else if (view.profiles === null) expect(way.subjects, where).toEqual(subjects.length > 0 ? [subjects] : []);
      else expect(way.profile, where).toEqual({ kind: 'choose', profiles: view.profiles, subject: subjects.length > 0 });
    }
  });

  it('what a closed result names is on the way: the level, the profile or the subjects', () => {
    for (const { where, way, view, bovenbouw } of everyWay()) {
      if (view.state !== 'closed') continue;
      const { need } = view;
      if (need.kind === 'level') expect(way.schools.length, where).toBeGreaterThan(0);
      else if (need.kind === 'subjects') expect(way.subjects, where).toEqual(need.groups);
      else if (way.profile.kind === 'other') expect(way.profile.profiles.some((pr) => need.profiles.includes(pr)), where).toBe(true);
      // The onderbouw result names the profiles that need nothing; the way keeps the chosen one, with the subjects to add.
      else expect([way.profile.kind, way.subjects.length > 0, bovenbouw], where).toEqual(['fits', true, false]);
    }
  });

  it('both pages show the same way for a pupil without extra subjects', () => {
    for (const p of PROFESSIONS) {
      for (const level of SCHOOL_LEVELS) {
        for (const profile of [null, ...profilesOf(level)]) {
          const [onderbouw, bovenbouw] = [wayOf(p, level, profile, null), wayOf(p, level, profile, new Set())];
          if (onderbouw.profile.kind !== 'fits') expect(onderbouw, `${p.id} ${level} ${profile}`).toEqual(bovenbouw);
          else expect({ ...onderbouw, profile: { kind: 'fits', without: [] } }, `${p.id} ${level} ${profile}`).toEqual(bovenbouw);
        }
      }
    }
  });

  it('another profile comes first only where the rule gives the chosen one no right', () => {
    let more = 0;
    for (const p of PROFESSIONS.filter((x) => x.level > 2)) {
      for (const level of ['havo', 'vwo'] as const) {
        const rule = admissionAt(p, level);
        const cells = HAVO_VWO_PROFILES.map((pr) => ({ pr, cell: cellRuleOf(rule, pr) }));
        const admitting = cells.filter((c) => c.cell.kind === 'admits').map((c) => c.pr);
        for (const { pr, cell } of cells) {
          const { profile, subjects, schools, left } = wayOf(p, level, pr, null);
          const where = `${p.id} ${level} ${pr}`;
          expect(profile.kind === 'other', where).toBe(cell.kind === 'noRight');
          if (cell.kind !== 'subjects') continue;
          // One step for each group, and the profiles that need no subject are named.
          expect(subjects.length, where).toBe(cell.groups.length);
          cell.groups.forEach((g, i) => expect(g, where).toEqual(expect.arrayContaining([...(subjects[i] ?? ['-'])])));
          expect(left, where).toBe(schools.length + cell.groups.length);
          expect(profile, where).toEqual({ kind: 'fits', without: admitting });
          if (cell.groups.length > 1) more++;
        }
      }
    }
    // Electrical engineer, scientist and architect with three profiles, pharmacist with two, mechatronics with one.
    expect(more).toBe(2 * (3 * 3 + 2 + 1));
  });

  it('never a dead end: a profile that is named leads there with the subjects it asks for', () => {
    for (const p of PROFESSIONS) {
      for (const level of ['havo', 'vwo'] as const) {
        for (const profile of [null, ...profilesOf(level)]) {
          for (const extras of SETS) {
            const step = wayOf(p, level, profile, extras).profile;
            if (step.kind !== 'choose' && step.kind !== 'other') continue;
            expect(step.profiles.length, `${p.id} ${level}`).toBeGreaterThan(0);
            for (const pr of step.profiles) {
              const next = wayOf(p, level, pr, extras);
              expect(next.profile.kind, `${p.id} ${level} ${pr}`).toBe('fits');
              expect(next.subjects.length, `${p.id} ${level} ${pr}`).toBe(Number(step.subject));
            }
          }
        }
      }
    }
  });

  it('a vmbo direction never adds a step', () => {
    for (const p of PROFESSIONS) {
      for (const level of SCHOOL_LEVELS.filter(isVmbo)) {
        for (const profile of profilesOf(level)) expect(early(p.id, level, profile)).toEqual(early(p.id, level));
      }
    }
  });
});

describe('the schools in between', () => {
  it('follow the steps of each level: mbo 2, mbo 4, havo 4, vwo 5 or a first year of hbo', () => {
    expect(early('kok', 'bbkb')).toMatchObject({ fits: true, schools: [], left: 0 });
    expect(early('verpleegkundige', 'bbkb').schools).toEqual([['mbo2']]);
    expect(early('journalist', 'bbkb').schools).toEqual([['mbo2'], ['mbo4']]);
    expect(early('journalist', 'gltl').schools).toEqual([['mbo4', 'havo4']]);
    expect(early('advocaat', 'bbkb').schools).toEqual([['mbo2'], ['mbo4'], ['hbo']]);
    expect(early('advocaat', 'gltl').schools).toEqual([['havo4'], ['vwo5', 'propedeuse']]);
    expect(early('advocaat', 'havo').schools).toEqual([['vwo5', 'propedeuse']]);
    expect(early('advocaat', 'vwo')).toMatchObject({ fits: true, schools: [] });
  });

  it('from a lower level there are never fewer', () => {
    for (const p of PROFESSIONS) {
      const n = SCHOOL_LEVELS.map((level) => early(p.id, level).schools.length);
      expect(n, p.id).toEqual([...n].sort((a, b) => b - a));
    }
  });
});

describe('the profile and the subjects on real rows', () => {
  it('Geneeskunde: N&T with biology or N&G with physics', () => {
    expect(early('arts', 'vwo')).toMatchObject({ profile: { kind: 'choose', profiles: ['nt', 'ng'], subject: true }, left: 2 });
    expect(early('arts', 'vwo', 'em')).toMatchObject({ profile: { kind: 'other', profiles: ['nt', 'ng'], subject: true }, left: 2 });
    expect(early('arts', 'vwo', 'ng')).toMatchObject({ profile: { kind: 'fits' }, subjects: [['natuurkunde']], left: 1 });
    expect(way('arts', 'vwo', 'ng', 'natuurkunde')).toMatchObject({ fits: true, subjects: [], left: 0 });
    // With physics chosen, N&G is the profile that needs nothing more.
    expect(way('arts', 'vwo', 'em', 'natuurkunde').profile).toEqual({ kind: 'other', profiles: ['ng'], subject: false });
    // From havo vwo 5 or a first year of hbo comes on top.
    expect(way('arts', 'havo', 'ng')).toMatchObject({ schools: [['vwo5', 'propedeuse']], subjects: [['natuurkunde']], left: 2 });
  });

  it('Mechatronica with C&M: two subjects; the onderbouw page names the profile that needs none too', () => {
    expect(way('mechatronica-engineer', 'havo', 'cm').subjects).toEqual([['wiskunde-a', 'wiskunde-b'], expect.arrayContaining(['natuurkunde'])]);
    expect(way('mechatronica-engineer', 'havo', 'cm', 'wiskunde-a')).toMatchObject({ subjects: [['natuurkunde']], left: 1 });
    expect(early('mechatronica-engineer', 'havo', 'cm')).toMatchObject({ profile: { kind: 'fits', without: ['nt'] }, left: 2 });
    expect(early('mechatronica-engineer', 'havo', 'cm').subjects).toEqual(way('mechatronica-engineer', 'havo', 'cm').subjects);
  });

  it('every profile is fine for mbo and for a study without a rule', () => {
    expect(early('kok', 'havo', 'cm').profile).toEqual({ kind: 'any' });
    expect(early('journalist', 'havo').profile).toEqual({ kind: 'any' });
  });
});

describe('wayChange', () => {
  const ways = (level: SchoolLevel, profile: SchoolProfile | null) => new Map(PROFESSIONS.map((p) => [p.id, wayOf(p, level, profile, null)]));

  it('names what fits now, what no longer does, and what came nearer or moved away', () => {
    const [before, after] = [ways('havo', 'nt'), ways('vwo', 'cm')];
    const c = wayChange(PROFESSIONS, before, after);
    const ids = (f: (was: Way, now: Way) => boolean) => PROFESSIONS.filter((p) => f(before.get(p.id)!, after.get(p.id)!)).map((p) => p.id);
    expect(c.gained.map((p) => p.id)).toEqual(ids((was, now) => !was.fits && now.fits));
    expect(c.lost.map((p) => p.id)).toEqual(ids((was, now) => was.fits && !now.fits));
    expect(c.nearer.map((p) => p.id)).toEqual(ids((was, now) => !was.fits && !now.fits && now.left < was.left));
    expect(c.further.map((p) => p.id)).toEqual(ids((was, now) => !was.fits && !now.fits && now.left > was.left));
    expect(c.gained.length).toBeGreaterThan(0);
    expect(c.lost.length).toBeGreaterThan(0);
  });

  it('is empty when nothing changed', () => {
    expect(wayChange(PROFESSIONS, ways('gltl', null), ways('gltl', 'zorg'))).toEqual({ gained: [], lost: [], nearer: [], further: [] });
  });
});
