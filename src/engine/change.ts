import { evaluate } from './scoring';
import { SUBJECT_IDS, type Profession, type Sliders, type SubjectId } from './types';

/** What one press on − or + did to the professions: "Alle beroepen" says it in words. */
export interface Change {
  readonly subject: SubjectId;
  /** The grade after the press. */
  readonly grade: number;
  readonly up: boolean;
  /** The grades after the press: the change is about these and no others. */
  readonly after: Sliders;
  /** Possible now, and not before. */
  readonly gained: readonly Profession[];
  /** Possible before, and now some steps away again. */
  readonly lost: readonly Profession[];
  /** Not possible before or after, with other steps left: the shortest way first. */
  readonly moved: readonly Profession[];
}

/** The change between two sets of grades that differ in one subject; null when they are equal. Lists keep the order of `professions`. */
export function changeOf(professions: readonly Profession[], before: Sliders, after: Sliders): Change | null {
  const subject = SUBJECT_IDS.find((s) => before[s] !== after[s]);
  if (subject === undefined) return null;
  const gained: Profession[] = [];
  const lost: Profession[] = [];
  const moved: { p: Profession; left: number }[] = [];
  for (const p of professions) {
    const was = evaluate(p, before).stepsToOpen;
    const left = evaluate(p, after).stepsToOpen;
    if (was === left) continue;
    if (left === 0) gained.push(p);
    else if (was === 0) lost.push(p);
    else moved.push({ p, left });
  }
  moved.sort((a, b) => a.left - b.left);
  return { subject, grade: after[subject], up: after[subject] > before[subject], after, gained, lost, moved: moved.map((m) => m.p) };
}
