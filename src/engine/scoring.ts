import {
  DEFAULT_GRADE,
  GRADE_MAX,
  GRADE_MIN,
  SUBJECT_IDS,
  type Profession,
  type Sliders,
  type SubjectId,
} from './types';

export interface Deficit {
  readonly subject: SubjectId;
  readonly have: number;
  readonly need: number;
}

export interface Evaluation {
  /** Every subject the profession names has reached its minimum. Nothing else counts. */
  readonly open: boolean;
  /** Subjects below the required minimum, largest gap first. */
  readonly deficits: readonly Deficit[];
  /** Smallest number of +1 grade steps that opens the profession: the sum of (need - have) over `deficits`. */
  readonly stepsToOpen: number;
}

export function clampGrade(v: number): number {
  if (!Number.isFinite(v)) return DEFAULT_GRADE;
  return Math.min(GRADE_MAX, Math.max(GRADE_MIN, Math.round(v)));
}

export function uniformSliders(v: number): Sliders {
  const g = clampGrade(v);
  return Object.fromEntries(SUBJECT_IDS.map((s) => [s, g])) as Record<SubjectId, number>;
}

export function withSlider(sliders: Sliders, subject: SubjectId, value: number): Sliders {
  return { ...sliders, [subject]: clampGrade(value) };
}

/** A profession is open when each of its own subjects reaches its minimum; the other subjects never matter. */
export function evaluate(p: Profession, sliders: Sliders): Evaluation {
  const deficits: Deficit[] = [];
  let stepsToOpen = 0;
  for (const n of p.needs) {
    const have = sliders[n.subject];
    if (have < n.min) {
      deficits.push({ subject: n.subject, have, need: n.min });
      stepsToOpen += n.min - have;
    }
  }
  deficits.sort((a, b) => b.need - b.have - (a.need - a.have));
  return { open: stepsToOpen === 0, deficits, stepsToOpen };
}

export function isOpen(p: Profession, sliders: Sliders): boolean {
  return p.needs.every((n) => sliders[n.subject] >= n.min);
}

export function openSet(professions: readonly Profession[], sliders: Sliders): Set<string> {
  return new Set(professions.filter((p) => isOpen(p, sliders)).map((p) => p.id));
}

/** Professions that become open if `subject` goes up by one (empty at the maximum). */
export function plusOne(
  professions: readonly Profession[],
  sliders: Sliders,
  subject: SubjectId,
): Profession[] {
  if (sliders[subject] >= GRADE_MAX) return [];
  const raised = withSlider(sliders, subject, sliders[subject] + 1);
  return professions.filter((p) => !isOpen(p, sliders) && isOpen(p, raised));
}
