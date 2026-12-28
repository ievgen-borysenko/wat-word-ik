import {
  HAVO_VWO_PROFILES,
  VMBO_DIRECTIONS,
  type ExamSubject,
  type HavoVwoProfile,
  type ProfileRule,
  type Profession,
  type RathoSubject,
  type SchoolLevel,
  type SchoolProfile,
  type VmboDirection,
} from './types';

/*
 * The onderbouw view: what is open from a school level and a profile. The bovenbouw
 * view shares this routing (routeWith) and judges the profile together with the
 * pupil's exam subjects instead (engine/exam.ts). `closed` is the name of a result here,
 * not a word on the pages: what they show is the way there (engine/way.ts).
 *
 *   open    this level and profile lead there directly;
 *   detour  reachable with one extra step, and the step is named;
 *   closed  not on this route for now: it needs another level or profile, and
 *           the view says which. Nothing is shown as closed for good.
 *
 * The profession's `level` stays the source of its diploma level:
 *
 *   0, 1 (no diploma, mbo 2-3)  open from every school level;
 *   2 (mbo 4)                   open from vmbo-gl/tl, havo and vwo. From vmbo-bb/kb
 *                               a detour: the page reads bb/kb as bb, the stricter
 *                               half, so mbo 2 comes first (with kb it is direct);
 *   3 (hbo)                     from havo and vwo by profile (`admission`, and
 *                               `admission.vwo` for vwo pupils): direct, one extra
 *                               subject, or another profile. From vmbo-gl/tl
 *                               a detour via mbo 4 (where profile rules do not apply)
 *                               or havo 4. From vmbo-bb/kb closed: from vmbo-gl/tl up;
 *   4 (wo)                      from vwo by profile, as hbo. From havo with a direct
 *                               profile a detour via vwo 5 or an hbo first year
 *                               (propedeuse); with another profile closed, naming the
 *                               profiles that admit. From vmbo closed: from havo up.
 *                               When no profile is direct (every admitting profile
 *                               needs an extra subject), havo is two steps short for
 *                               those profiles: closed from vwo up; a profile without
 *                               admission names the profiles that admit.
 *
 * A vmbo direction never closes anything: a vmbo diploma of any direction admits
 * to mbo. It only says which mbo professions fit it best (fitOf).
 *
 * Without a chosen profile, havo and vwo show what the level alone decides: open
 * when every profile opens it, otherwise the best any profile reaches, with the
 * profiles that reach it.
 *
 * Order of the levels. Without a profile, and with a profile that admits to the
 * programme (direct or with one extra subject), a higher level never makes a
 * profession less open. A havo or vwo profile without admission is the one exception: it
 * closes an hbo or wo profession, with the profiles that do admit, while vmbo-gl/tl has
 * the same hbo profession one step away via mbo 4. That is deliberate: from vmbo-gl/tl
 * mbo 4 is the normal next school; for a havo or vwo pupil it is a route of several
 * years, not one extra step, and showing it would erase what the profile changes.
 */

export type RouteState = 'open' | 'detour' | 'closed';

/** One extra step. A detour lists one or two of them as alternatives: either is enough. */
export type RouteStep =
  /** An extra exam subject in the profile. */
  | { readonly kind: 'subject'; readonly subject: ExamSubject }
  /** vmbo-bb: an mbo 2 diploma first (with kb, mbo 4 is direct). */
  | { readonly kind: 'mbo2' }
  /** mbo 4 first, then hbo: the profile rules do not apply on that route. */
  | { readonly kind: 'mbo4' }
  /** vmbo-gl/tl diploma with one extra subject, then havo 4. */
  | { readonly kind: 'havo4' }
  /** havo diploma, then vwo 5. */
  | { readonly kind: 'vwo5' }
  /** havo, then the first year of hbo (propedeuse), then wo. */
  | { readonly kind: 'propedeuse' };

/**
 * What a closed profession needs: a level from `from` up, or one of these profiles at this
 * level; on the bovenbouw view also the exam subjects still missing, as groups of
 * which each needs one subject (engine/exam.ts). The onderbouw view never names
 * subjects for a closed one.
 */
export type ClosedNeed =
  | { readonly kind: 'level'; readonly from: SchoolLevel }
  | { readonly kind: 'profile'; readonly profiles: readonly HavoVwoProfile[] }
  | { readonly kind: 'subjects'; readonly groups: readonly (readonly RathoSubject[])[] };

export type RouteView =
  | { readonly state: 'open' }
  | {
      readonly state: 'detour';
      /** Alternatives, either is enough; empty when choosing one of `profiles` is the whole step. */
      readonly steps: readonly RouteStep[];
      /** Without a chosen profile: the profiles that reach this; null when every profile does. */
      readonly profiles: readonly HavoVwoProfile[] | null;
    }
  | { readonly state: 'closed'; readonly need: ClosedNeed };

const OPEN: RouteView = { state: 'open' };

export function isVmbo(level: SchoolLevel): boolean {
  return level === 'bbkb' || level === 'gltl';
}

/** The profile buttons of a level: four vmbo directions, or the four havo and vwo profiles. */
export function profilesOf(level: SchoolLevel): readonly SchoolProfile[] {
  return isVmbo(level) ? VMBO_DIRECTIONS : HAVO_VWO_PROFILES;
}

/** `profile` when it belongs to `level`, else null ("not chosen yet"). */
export function validProfile(level: SchoolLevel, profile: string | null): SchoolProfile | null {
  return profile !== null && (profilesOf(level) as readonly string[]).includes(profile) ? (profile as SchoolProfile) : null;
}

export function isHavoVwoProfile(profile: SchoolProfile | null): profile is HavoVwoProfile {
  return profile !== null && (HAVO_VWO_PROFILES as readonly string[]).includes(profile);
}

/** Every profile direct: the fallback for a profession without admission data (the data test forbids that). */
const ANY_PROFILE: ProfileRule = { direct: HAVO_VWO_PROFILES, bridge: {} };

function admissionOf(p: Profession): ProfileRule {
  return p.admission ?? ANY_PROFILE;
}

/**
 * The admission rule that holds at a school level: for hbo at vwo the vwo rule
 * (`admission.vwo`), else the rule of `admission` (the havo rule for hbo, the vwo rule
 * for wo). Without a vwo rule, hbo at vwo uses the havo rule.
 */
export function admissionAt(p: Profession, level: SchoolLevel): ProfileRule {
  if (p.level === 3 && level === 'vwo' && p.admission?.vwo !== undefined) return p.admission.vwo;
  return admissionOf(p);
}

/** The profiles a closed profession names: the direct ones, or, when none is direct, those with one extra subject. */
export function admittingProfiles(a: ProfileRule): readonly HavoVwoProfile[] {
  return a.direct.length > 0 ? a.direct : HAVO_VWO_PROFILES.filter((pr) => a.bridge[pr] !== undefined);
}

const FROM_VWO: ClosedNeed = { kind: 'level', from: 'vwo' };

/** hbo from havo or vwo, and wo from vwo: by the profile, with the rule of that level. */
function byAdmission(a: ProfileRule, profile: HavoVwoProfile): RouteView {
  if (a.direct.includes(profile)) return OPEN;
  const subject = a.bridge[profile];
  if (subject !== undefined) return { state: 'detour', steps: [{ kind: 'subject', subject }], profiles: null };
  return { state: 'closed', need: { kind: 'profile', profiles: admittingProfiles(a) } };
}

/**
 * How one havo or vwo profile fares against an admission rule. The routing by level is
 * the same on both school views; only this judgement differs. The onderbouw view
 * judges the profile alone (PROFILE_ONLY, from `direct` and `bridge`); the bovenbouw
 * view judges the profile together with the pupil's exam subjects (engine/exam.ts).
 */
export interface ProfileJudge {
  /** hbo from havo or vwo, and wo from vwo: the result for this profile under the rule of that level. */
  readonly atLevel: (rule: ProfileRule, profile: HavoVwoProfile) => RouteView;
  /**
   * wo from havo, with this profile and the vwo rule: null when the profile meets the
   * rule, so that vwo 5 or an hbo first year is the one step; otherwise what the closed
   * result names. A profile without admission names the profiles that admit, never the
   * level: vwo would not admit it either.
   */
  readonly fromHavo: (rule: ProfileRule, profile: HavoVwoProfile) => ClosedNeed | null;
}

/**
 * The onderbouw judgement: the profile alone, before any subject is chosen. From havo,
 * a direct profile is one step; a profile that admits with an extra subject is two
 * steps short, which the result says as "from vwo up" when no profile is direct (else it
 * names the direct ones); a profile in neither list names the profiles that admit.
 */
export const PROFILE_ONLY: ProfileJudge = {
  atLevel: byAdmission,
  fromHavo: (rule, profile) => {
    if (rule.direct.includes(profile)) return null;
    if (rule.direct.length === 0 && rule.bridge[profile] !== undefined) return FROM_VWO;
    return { kind: 'profile', profiles: admittingProfiles(rule) };
  },
};

/** wo from havo: one step via vwo 5 or an hbo first year when the profile meets the vwo rule, else closed with what the judge names. */
function woFromHavo(judge: ProfileJudge, p: Profession, profile: HavoVwoProfile): RouteView {
  const need = judge.fromHavo(admissionOf(p), profile);
  if (need === null) return { state: 'detour', steps: [{ kind: 'vwo5' }, { kind: 'propedeuse' }], profiles: null };
  return { state: 'closed', need };
}

function sameStep(a: RouteStep, b: RouteStep): boolean {
  return a.kind === b.kind && (a.kind !== 'subject' || (b.kind === 'subject' && a.subject === b.subject));
}

/** No profile chosen yet: what the level alone decides, over every profile. */
function overProfiles(byProfile: (profile: HavoVwoProfile) => RouteView): RouteView {
  const views = HAVO_VWO_PROFILES.map((profile) => ({ profile, view: byProfile(profile) }));
  const reaching = (state: RouteState) => views.filter((v) => v.view.state === state);
  const open = reaching('open');
  if (open.length === views.length) return OPEN;
  if (open.length > 0) return { state: 'detour', steps: [], profiles: open.map((v) => v.profile) };
  const detour = reaching('detour');
  if (detour.length > 0) {
    const steps: RouteStep[] = [];
    for (const { view } of detour) {
      if (view.state !== 'detour') continue;
      for (const s of view.steps) if (!steps.some((t) => sameStep(s, t))) steps.push(s);
    }
    return { state: 'detour', steps, profiles: detour.length === views.length ? null : detour.map((v) => v.profile) };
  }
  // Every profile closed: no havo or vwo route is shaped like this, but say what the first one needs.
  return views[0]?.view ?? OPEN;
}

/** What a level and a profile (or none yet) say about one profession, on the onderbouw view. */
export function routeOf(p: Profession, level: SchoolLevel, profile: SchoolProfile | null): RouteView {
  return routeWith(PROFILE_ONLY, p, level, profile);
}

/**
 * The routing by level, with `judge` for the havo and vwo profiles. Below the
 * programme's level the steps are the same on both views: mbo 2 first, via mbo 4 or
 * havo 4, via vwo 5 or an hbo first year.
 */
export function routeWith(judge: ProfileJudge, p: Profession, level: SchoolLevel, profile: SchoolProfile | null): RouteView {
  const chosen = isHavoVwoProfile(profile) ? profile : null;
  const pick = (byProfile: (profile: HavoVwoProfile) => RouteView) =>
    chosen === null ? overProfiles(byProfile) : byProfile(chosen);
  switch (p.level) {
    case 0:
    case 1:
      return OPEN;
    case 2:
      return level === 'bbkb' ? { state: 'detour', steps: [{ kind: 'mbo2' }], profiles: null } : OPEN;
    case 3:
      if (level === 'bbkb') return { state: 'closed', need: { kind: 'level', from: 'gltl' } };
      if (level === 'gltl') return { state: 'detour', steps: [{ kind: 'mbo4' }, { kind: 'havo4' }], profiles: null };
      return pick((pr) => judge.atLevel(admissionAt(p, level), pr));
    case 4:
      if (isVmbo(level)) {
        return { state: 'closed', need: { kind: 'level', from: admissionOf(p).direct.length > 0 ? 'havo' : 'vwo' } };
      }
      if (level === 'havo') {
        if (chosen !== null) return woFromHavo(judge, p, chosen);
        // No profile yet, and no profile reaches it in one step: what is missing is the level.
        const view = overProfiles((pr) => woFromHavo(judge, p, pr));
        return view.state === 'closed' ? { state: 'closed', need: FROM_VWO } : view;
      }
      return pick((pr) => judge.atLevel(admissionAt(p, level), pr));
  }
}

/** How a vmbo direction relates to an mbo profession: the direction that fits best, and whether it is yours. */
export interface Fit {
  readonly direction: VmboDirection;
  /** null while no direction is chosen. */
  readonly yours: boolean | null;
}

/** Only for mbo professions at a vmbo level; never a reason to close anything. */
export function fitOf(p: Profession, level: SchoolLevel, profile: SchoolProfile | null): Fit | null {
  if (!isVmbo(level) || p.vmbo === undefined) return null;
  const chosen = profile !== null && (VMBO_DIRECTIONS as readonly string[]).includes(profile) ? profile : null;
  return { direction: p.vmbo, yours: chosen === null ? null : chosen === p.vmbo };
}
