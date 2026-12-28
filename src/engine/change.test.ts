import { describe, expect, it } from 'vitest';
import { PROFESSIONS } from '../data/professions';
import { changeOf } from './change';
import { evaluate, openSet, plusOne, uniformSliders, withSlider } from './scoring';
import { GRADE_MAX, GRADE_MIN, SUBJECT_IDS } from './types';

const ids = (list: readonly { id: string }[]) => list.map((p) => p.id);

describe('what one press did', () => {
  it('a + names what it made possible, the same professions as plusOne', () => {
    const before = withSlider(uniformSliders(6), 'techniek', 5);
    const c = changeOf(PROFESSIONS, before, withSlider(before, 'techniek', 6));
    expect(c).toMatchObject({ subject: 'techniek', grade: 6, up: true, lost: [] });
    expect(ids(c!.gained).length).toBeGreaterThan(0);
    expect(c!.gained).toEqual(plusOne(PROFESSIONS, before, 'techniek'));
  });

  it('a − is the same change the other way round', () => {
    const low = withSlider(uniformSliders(6), 'techniek', 5);
    const high = uniformSliders(6);
    const up = changeOf(PROFESSIONS, low, high)!;
    const down = changeOf(PROFESSIONS, high, low)!;
    expect(down).toMatchObject({ grade: 5, up: false, gained: [] });
    expect(down.lost).toEqual(up.gained);
    expect(new Set(ids(down.moved))).toEqual(new Set(ids(up.moved)));
  });

  it('equal grades are no change', () => {
    expect(changeOf(PROFESSIONS, uniformSliders(6), uniformSliders(6))).toBeNull();
    const top = uniformSliders(GRADE_MAX);
    expect(changeOf(PROFESSIONS, top, withSlider(top, 'kunst', GRADE_MAX + 1))).toBeNull();
  });

  it('for every subject and every equal grade: each profession is in the one list where its steps put it, nearest first', () => {
    for (let g = GRADE_MIN; g < GRADE_MAX; g++) {
      const before = uniformSliders(g);
      for (const subject of SUBJECT_IDS) {
        const after = withSlider(before, subject, g + 1);
        const c = changeOf(PROFESSIONS, before, after)!;
        const where = `${subject} from ${g}`;
        const steps = (s: typeof before) => new Map(PROFESSIONS.map((p) => [p.id, evaluate(p, s).stepsToOpen]));
        const [was, left] = [steps(before), steps(after)];
        const changed = PROFESSIONS.filter((p) => was.get(p.id) !== left.get(p.id));
        expect([...ids(c.gained), ...ids(c.lost), ...ids(c.moved)].sort(), where).toEqual(ids(changed).sort());
        const [openWas, openNow] = [openSet(PROFESSIONS, before), openSet(PROFESSIONS, after)];
        expect(ids(c.gained), where).toEqual([...openNow].filter((id) => !openWas.has(id)));
        const order = c.moved.map((p) => left.get(p.id)!);
        expect(order, where).toEqual([...order].sort((a, b) => a - b));
      }
    }
  });
});
