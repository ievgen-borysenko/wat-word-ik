import { examJudge } from './exam';
import { admissionAt, isHavoVwoProfile, isVmbo, routeWith, type RouteState } from './route';
import {
  HAVO_VWO_PROFILES,
  type ExamSubject,
  type HavoVwoProfile,
  type Profession,
  type RathoSubject,
  type SchoolLevel,
  type SchoolProfile,
} from './types';

/*
 * The way from a school level, a profile and, on the bovenbouw page, exam subjects to a
 * profession: what the two school pages show as steps. It holds no admission rule of its
 * own. Whether the choices fit is the result of route.ts and exam.ts (`fits`: open there),
 * and what is still missing comes from the full rule of the study, on both pages: the
 * onderbouw page, where no subject is chosen yet, shows the way of a pupil without any.
 * Where route.ts closes a profile whose rule asks for two or more subjects, the way keeps
 * the profile and names them, one step for each group.
 *
 * Where those only say "from vmbo-gl/tl up" or "from havo up", the way names the schools in
 * between, one after the other, each of them a step that route.ts knows from the school
 * before it: mbo 2 and then mbo 4 from vmbo-bb to hbo, havo 4 and then vwo 5 (or an hbo
 * first year) from vmbo-gl/tl to wo. From vmbo-bb/kb wo is reached via hbo.
 */

/** A school between this one and the study. `propedeuse` is a first year of hbo. */
export type School = 'mbo2' | 'mbo4' | 'havo4' | 'vwo5' | 'propedeuse' | 'hbo';

export type ProfileStep =
  /** Every profile is fine, and at vmbo every direction. */
  | { readonly kind: 'any' }
  /**
   * The chosen profile is fine; `subjects` says what it still needs. `without`: the profiles
   * that need no extra subject, while the choice of a profile is still ahead (onderbouw) and
   * the chosen one does need one; else empty.
   */
  | { readonly kind: 'fits'; readonly without: readonly HavoVwoProfile[] }
  /**
   * No profile is chosen yet, or the chosen one does not lead there: these do. With
   * `subject`, each of them needs an extra subject as well.
   */
  | { readonly kind: 'choose' | 'other'; readonly profiles: readonly HavoVwoProfile[]; readonly subject: boolean };

export interface Way {
  /** The choices lead there directly: the profession is open in route.ts or exam.ts. */
  readonly fits: boolean;
  /** The schools in between, in order; where there are two, either is enough. */
  readonly schools: readonly (readonly School[])[];
  readonly profile: ProfileStep;
  /** What the chosen profile still needs: of each group one subject, and one step each. */
  readonly subjects: readonly (readonly RathoSubject[])[];
  /** The number of steps still to take: 0 exactly when it fits. */
  readonly left: number;
}

function schoolsBetween(p: Profession, level: SchoolLevel): readonly (readonly School[])[] {
  if (p.level <= 1) return [];
  if (p.level === 2) return level === 'bbkb' ? [['mbo2']] : [];
  if (p.level === 3) return level === 'bbkb' ? [['mbo2'], ['mbo4']] : level === 'gltl' ? [['mbo4', 'havo4']] : [];
  if (level === 'bbkb') return [['mbo2'], ['mbo4'], ['hbo']];
  const fromHavo: readonly School[] = ['vwo5', 'propedeuse'];
  return level === 'gltl' ? [['havo4'], fromHavo] : level === 'havo' ? [fromHavo] : [];
}

/** `extras`: the exam subjects on top of the profile, or null on the onderbouw page, where none is chosen yet. */
export function wayOf(p: Profession, level: SchoolLevel, profile: SchoolProfile | null, extras: ReadonlySet<ExamSubject> | null): Way {
  const judge = examJudge(extras ?? new Set());
  const fits = routeWith(judge, p, level, profile).state === 'open';
  const schools = schoolsBetween(p, level);
  const way = (step: ProfileStep, subjects: Way['subjects'] = []): Way => {
    const profileSteps = step.kind === 'choose' || step.kind === 'other' ? 1 + Number(step.subject) : 0;
    return { fits, schools, profile: step, subjects, left: schools.length + profileSteps + subjects.length };
  };
  // To mbo every profile and direction is fine; from vmbo the direction never decides.
  if (p.level <= 2 || isVmbo(level)) return way({ kind: 'any' });

  // The rule for the study itself. From havo to wo that is the rule for vwo, whatever comes in between.
  const rule = admissionAt(p, level);
  const views = HAVO_VWO_PROFILES.map((pr) => ({ pr, view: judge.atLevel(rule, pr) }));
  const reaching = (state: RouteState) => views.filter((v) => v.view.state === state).map((v) => v.pr);
  const direct = reaching('open');
  const profiles = direct.length > 0 ? direct : reaching('detour');
  const subject = direct.length === 0;

  if (rule.direct.length === HAVO_VWO_PROFILES.length) return way({ kind: 'any' });
  if (!isHavoVwoProfile(profile)) {
    return way(direct.length === HAVO_VWO_PROFILES.length ? { kind: 'any' } : { kind: 'choose', profiles, subject });
  }
  const view = judge.atLevel(rule, profile);
  if (view.state === 'open') return way({ kind: 'fits', without: [] });
  const fitting: ProfileStep = { kind: 'fits', without: extras === null ? direct : [] };
  if (view.state === 'detour') return way(fitting, [view.steps.flatMap((s) => (s.kind === 'subject' ? [s.subject] : []))]);
  if (view.need.kind === 'subjects') return way(fitting, view.need.groups);
  return way({ kind: 'other', profiles, subject });
}

/** What one choice did to the professions. The lists keep the order of `professions`. */
export interface WayChange {
  /** Fits now, and did not before. */
  readonly gained: readonly Profession[];
  /** Did fit, and now has steps to take. */
  readonly lost: readonly Profession[];
  /** Does not fit before or after, with fewer steps left, or more. */
  readonly nearer: readonly Profession[];
  readonly further: readonly Profession[];
}

export function wayChange(professions: readonly Profession[], before: ReadonlyMap<string, Way>, after: ReadonlyMap<string, Way>): WayChange {
  const change = { gained: [] as Profession[], lost: [] as Profession[], nearer: [] as Profession[], further: [] as Profession[] };
  for (const p of professions) {
    const was = before.get(p.id)?.left ?? 0;
    const left = after.get(p.id)?.left ?? 0;
    if (was === left) continue;
    if (left === 0) change.gained.push(p);
    else if (was === 0) change.lost.push(p);
    else (left < was ? change.nearer : change.further).push(p);
  }
  return change;
}
