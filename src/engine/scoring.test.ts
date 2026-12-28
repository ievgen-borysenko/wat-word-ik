import { describe, expect, it } from 'vitest';
import { PROFESSIONS, PROFESSION_BY_ID } from '../data/professions';
import { evaluate, isOpen, openSet, plusOne, uniformSliders, withSlider } from './scoring';
import { GRADE_MAX, SUBJECT_IDS, type Sliders, type SubjectId } from './types';

function sliders(base: number, over: Partial<Record<SubjectId, number>> = {}): Sliders {
  return { ...uniformSliders(base), ...over };
}

function stepsById(id: string, s: Sliders) {
  const p = PROFESSION_BY_ID.get(id);
  if (!p) throw new Error(`unknown profession ${id}`);
  return evaluate(p, s).stepsToOpen;
}

const ENGINEERS = [
  'elektrotechnisch-ingenieur',
  'mechatronica-engineer',
  'software-engineer',
  'bouwkundig-ingenieur',
  'electrical-engineer',
];

/** Small deterministic PRNG (mulberry32), so the property test is reproducible. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('scenarios', () => {
  it('1. all sliders 3: exactly the level-0 professions are open', () => {
    const open = openSet(PROFESSIONS, sliders(3));
    const level0 = PROFESSIONS.filter((p) => p.level === 0).map((p) => p.id);
    expect([...open].sort()).toEqual([...level0].sort());
  });

  it('2. all sliders 10: all 36 are open', () => {
    expect(openSet(PROFESSIONS, sliders(10)).size).toBe(36);
  });

  it('3. all sliders 6: no wo profession open, at least 5 of level >= 1 open', () => {
    const s = sliders(6);
    const open = PROFESSIONS.filter((p) => isOpen(p, s));
    expect(open.filter((p) => p.level === 4)).toEqual([]);
    expect(open.filter((p) => p.level >= 1).length).toBeGreaterThanOrEqual(5);
  });

  it('4. strong in maths, physics and technology: robotics engineer open, lawyer and archaeologist not', () => {
    const s = sliders(6, { wiskunde: 8, natuurkunde: 8, techniek: 7 });
    expect(stepsById('mechatronica-engineer', s)).toBe(0);
    expect(stepsById('advocaat', s)).toBeGreaterThan(0);
    expect(stepsById('archeoloog', s)).toBeGreaterThan(0);
  });

  it('5. strong in history, geography and languages, weak in maths and physics: word-and-society jobs open, engineers steps away', () => {
    const s = sliders(6, { geschiedenis: 9, nederlands: 9, engels: 8, aardrijkskunde: 7, wiskunde: 4, natuurkunde: 4 });
    for (const id of ['archeoloog', 'journalist', 'advocaat']) expect(stepsById(id, s), id).toBe(0);
    for (const id of ENGINEERS) expect(stepsById(id, s), id).toBeGreaterThan(2);
  });

  it('6. monotonic: raising any slider by one never closes a profession (500 seeded vectors)', () => {
    const rand = rng(20261111);
    for (let i = 0; i < 500; i++) {
      const base = Object.fromEntries(SUBJECT_IDS.map((id) => [id, 1 + Math.floor(rand() * 10)])) as Sliders;
      const before = openSet(PROFESSIONS, base);
      for (const subj of SUBJECT_IDS) {
        if (base[subj] >= GRADE_MAX) continue;
        const after = openSet(PROFESSIONS, withSlider(base, subj, base[subj] + 1));
        for (const id of before) expect(after.has(id), `${id} closed when ${subj} went up`).toBe(true);
      }
    }
  });

  it('7. plusOne equals the difference of the open sets', () => {
    const rand = rng(7);
    for (let i = 0; i < 100; i++) {
      const base = Object.fromEntries(SUBJECT_IDS.map((id) => [id, 1 + Math.floor(rand() * 10)])) as Sliders;
      const before = openSet(PROFESSIONS, base);
      for (const subj of SUBJECT_IDS) {
        const got = plusOne(PROFESSIONS, base, subj).map((p) => p.id).sort();
        if (base[subj] >= GRADE_MAX) {
          expect(got).toEqual([]);
          continue;
        }
        const after = openSet(PROFESSIONS, withSlider(base, subj, base[subj] + 1));
        const diff = [...after].filter((id) => !before.has(id)).sort();
        expect(got).toEqual(diff);
      }
    }
  });
});

describe('picture is convincing', () => {
  it('dragging any one slider from 3 to 10 (rest at 6) changes the steps of at least 3 professions', () => {
    for (const subj of SUBJECT_IDS) {
      const low = sliders(6, { [subj]: 3 });
      const high = sliders(6, { [subj]: 10 });
      const changed = PROFESSIONS.filter((p) => evaluate(p, low).stepsToOpen !== evaluate(p, high).stepsToOpen).length;
      expect(changed, subj).toBeGreaterThanOrEqual(3);
    }
  });
});

/*
 * What the minimums in the data are chosen for (docs/methodology.md, "Professions").
 * All 6s are the grades every visit starts with. With uneven grades the levels may overlap.
 */
describe('from a 6 in every subject, a higher level is further away', () => {
  const steps = (level: number) => PROFESSIONS.filter((p) => p.level === level).map((p) => evaluate(p, sliders(6)).stepsToOpen);
  const range = (level: number) => [Math.min(...steps(level)), Math.max(...steps(level))];

  it('each level has its own number of steps, and no two levels overlap', () => {
    expect(range(0), 'no diploma').toEqual([0, 0]);
    expect(range(1), 'mbo 2-3').toEqual([0, 0]);
    expect(range(2), 'mbo 4').toEqual([1, 1]);
    expect(range(3), 'hbo').toEqual([2, 3]);
    expect(range(4), 'wo').toEqual([4, 7]);
  });

  it('so 13 professions are open: all without a diploma and all of mbo 2-3', () => {
    const open = PROFESSIONS.filter((p) => isOpen(p, sliders(6)));
    expect(open).toHaveLength(13);
    expect(open).toEqual(PROFESSIONS.filter((p) => p.level <= 1));
  });

  // The pages may count on this limit, so it stands apart from the ranges above.
  it('no profession is more than 8 steps away', () => {
    for (const p of PROFESSIONS) expect(evaluate(p, sliders(6)).stepsToOpen, p.id).toBeLessThanOrEqual(8);
  });
});

describe('evaluate', () => {
  it('a profession is open exactly when each of its own subjects reaches its minimum', () => {
    const p = PROFESSION_BY_ID.get('mechatronica-engineer')!;
    // needs maths 7, physics 7, technology 7, English 5
    const met = { wiskunde: 7, natuurkunde: 7, techniek: 7, engels: 5 };
    expect(evaluate(p, sliders(7))).toEqual({ open: true, deficits: [], stepsToOpen: 0 });
    // The other subjects never matter: all of them at the lowest grade, and no average counts.
    expect(evaluate(p, sliders(1, met))).toEqual({ open: true, deficits: [], stepsToOpen: 0 });
    expect(evaluate(p, sliders(10, { ...met, engels: 4 }))).toEqual({
      open: false,
      deficits: [{ subject: 'engels', have: 4, need: 5 }],
      stepsToOpen: 1,
    });
  });

  it('the steps are the points missing on its own subjects, for every profession and every equal grade', () => {
    for (const p of PROFESSIONS) {
      for (let g = 1; g <= GRADE_MAX; g++) {
        const steps = p.needs.reduce((n, need) => n + Math.max(0, need.min - g), 0);
        const e = evaluate(p, sliders(g));
        expect(e.stepsToOpen, `${p.id} at ${g}`).toBe(steps);
        expect(e.open, `${p.id} at ${g}`).toBe(steps === 0);
        expect(isOpen(p, sliders(g)), `${p.id} at ${g}`).toBe(steps === 0);
      }
    }
  });

  it('a grade in a subject that a profession does not name never changes its steps', () => {
    const rand = rng(28);
    for (let i = 0; i < 100; i++) {
      const base = Object.fromEntries(SUBJECT_IDS.map((id) => [id, 1 + Math.floor(rand() * 10)])) as Sliders;
      for (const p of PROFESSIONS) {
        const own = new Set(p.needs.map((n) => n.subject));
        for (const subj of SUBJECT_IDS) {
          if (own.has(subj)) continue;
          for (const v of [1, GRADE_MAX]) expect(evaluate(p, withSlider(base, subj, v)), `${p.id} ${subj}`).toEqual(evaluate(p, base));
        }
      }
    }
  });

  it('the deficits are the subjects below their minimum, largest gap first', () => {
    const p = PROFESSION_BY_ID.get('journalist')!; // Dutch 7, English 7, history 6
    expect(evaluate(p, sliders(6)).deficits).toEqual([
      { subject: 'nederlands', have: 6, need: 7 },
      { subject: 'engels', have: 6, need: 7 },
    ]);
    expect(evaluate(p, sliders(5)).deficits.map((d) => [d.subject, d.need - d.have])).toEqual([['nederlands', 2], ['engels', 2], ['geschiedenis', 1]]);
    expect(evaluate(p, sliders(7)).deficits).toEqual([]);
  });
});
