import { evaluate, type Evaluation } from './scoring';
import type { Profession, Sliders, SubjectId } from './types';

/** Language-free hint item; the UI turns it into a sentence. */
export interface Gap {
  readonly subject: SubjectId;
  readonly have: number;
  readonly need: number;
  readonly points: number;
}

/** Why a profession is not open: every subject below its minimum. */
export function why(p: Profession, sliders: Sliders): Gap[] {
  return gapsOf(evaluate(p, sliders));
}

/** The gaps of an evaluation, largest first (the order of its deficits). */
export function gapsOf(e: Evaluation): Gap[] {
  return e.deficits.map((d) => ({ ...d, points: d.need - d.have }));
}

/** Up to `limit` gaps, largest first: "what to pay attention to now". */
export function focus(p: Profession, sliders: Sliders, limit = 3): Gap[] {
  return focusOf(evaluate(p, sliders), limit);
}

/** Same as `focus`, from an evaluation the caller already has. */
export function focusOf(e: Evaluation, limit = 3): Gap[] {
  return gapsOf(e).slice(0, limit);
}

/** The family ladder of a profession, ordered by rung. */
export function ladder(professions: readonly Profession[], p: Profession): Profession[] {
  return professions.filter((q) => q.family === p.family).sort((a, b) => a.rung - b.rung);
}

export function nextRung(professions: readonly Profession[], p: Profession): Profession | undefined {
  return professions.find((q) => q.family === p.family && q.rung === p.rung + 1);
}
