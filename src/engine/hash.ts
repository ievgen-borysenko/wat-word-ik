import { isVmbo, validProfile } from './route';
import { uniformSliders } from './scoring';
import {
  DEFAULT_GRADE,
  EXAM_SUBJECTS,
  LANGS,
  SCHOOL_LEVELS,
  SUBJECT_IDS,
  type ExamSubject,
  type Lang,
  type SchoolLevel,
  type SchoolProfile,
  type Sliders,
  type SubjectId,
} from './types';

/**
 * URL hash state, e.g. `#s=6666666666&g=arts&l=ua`.
 * Sliders are one character each in SUBJECT_IDS order; 10 is written as `a`.
 * `lang` is null unless the language came with the link or was picked on the
 * page, so a guessed browser language never ends up in a shared link.
 *
 * One more field is not state: the view-switch marker `v=1` (VIEW_MARKER). The link
 * to the other view adds it when the grades on screen are the user's own, so the
 * page it opens does not say they came from a link. It carries no data, only the
 * exact `v=1` counts, decodeHash ignores it, and encodeHash never writes it: the
 * page's first write of its own hash removes it from the address.
 */
export interface HashState {
  readonly sliders: Sliders;
  readonly goal: string | null;
  readonly lang: Lang | null;
}

function gradeChar(v: number): string {
  return v === 10 ? 'a' : String(v);
}

function charGrade(c: string): number | null {
  if (c === 'a') return 10;
  if (c >= '1' && c <= '9' && c.length === 1) return Number(c);
  return null;
}

export function encodeSliders(sliders: Sliders): string {
  return SUBJECT_IDS.map((s) => gradeChar(sliders[s])).join('');
}

export function decodeSliders(raw: string | null): Sliders | null {
  if (raw === null || raw.length !== SUBJECT_IDS.length) return null;
  const out = {} as Record<SubjectId, number>;
  for (let i = 0; i < SUBJECT_IDS.length; i++) {
    const g = charGrade(raw.charAt(i));
    if (g === null) return null;
    out[SUBJECT_IDS[i] as SubjectId] = g;
  }
  return out;
}

export function encodeHash(state: HashState): string {
  const parts = [`s=${encodeSliders(state.sliders)}`];
  if (state.goal) parts.push(`g=${encodeURIComponent(state.goal)}`);
  if (state.lang) parts.push(`l=${state.lang}`);
  return `#${parts.join('&')}`;
}

/** The view-switch marker, as it appears in the hash. */
export const VIEW_MARKER = 'v=1';

/** `hash` (as encodeHash writes it) with the view-switch marker added at the end. */
export function withViewMarker(hash: string): string {
  return `${hash}&${VIEW_MARKER}`;
}

function parseParams(hash: unknown): URLSearchParams | null {
  if (typeof hash !== 'string') return null;
  try {
    return new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  } catch {
    return null;
  }
}

/** True when the hash carries a valid `s=` field: the grades came with the link. */
export function hashHasSliders(hash: unknown): boolean {
  const params = parseParams(hash);
  return params !== null && decodeSliders(params.get('s')) !== null;
}

/**
 * True when the hash carries the view-switch marker: `v=1` exactly (the first `v`
 * field), anything else is not the marker. Says nothing about the other fields.
 */
export function hashHasViewMarker(hash: unknown): boolean {
  const params = parseParams(hash);
  return params !== null && params.get('v') === '1';
}

/** Never throws: any field that does not parse falls back to its default. */
export function decodeHash(hash: unknown, knownIds: ReadonlySet<string>): HashState {
  const fallback: HashState = { sliders: uniformSliders(DEFAULT_GRADE), goal: null, lang: null };
  const params = parseParams(hash);
  if (params === null) return fallback;
  return { sliders: decodeSliders(params.get('s')) ?? fallback.sliders, ...decodeShared(params, knownIds) };
}

/*
 * The two school pages, for secondary school, have their own state in the same style:
 *
 *   #n=vwo&p=ng&x=wb.na&g=arts&a=1&l=nl
 *
 *   n  the school level (SCHOOL_LEVELS);
 *   p  the profile, or the vmbo direction, of that level, left out while none is chosen;
 *   x  bovenbouw.html only: the exam subjects on top of the profile, at havo and vwo;
 *   g  the chosen profession, as on the pages for groep 6-8;
 *   a  `1` on the view with all professions, else left out;
 *   l  the language, as above.
 *
 * Each page reads only its own keys: decodeHash ignores `n`, `p`, `x` and `a`,
 * decodeSchoolHash ignores `s` and the view-switch marker, and the first write of a page's
 * own hash drops whatever it does not own.
 */
export interface SchoolHashState {
  readonly level: SchoolLevel;
  readonly profile: SchoolProfile | null;
  /** In the order of EXAM_SUBJECTS, each once. */
  readonly extras: readonly ExamSubject[];
  readonly goal: string | null;
  /** The view with all professions. */
  readonly all: boolean;
  readonly lang: Lang | null;
}

/** The level shown when the link names none: havo, the middle of the four. */
export const DEFAULT_SCHOOL_LEVEL: SchoolLevel = 'havo';

/**
 * The code of each exam subject in `x`. Stable: links depend on it. The codes are joined
 * with `.` in the order of EXAM_SUBJECTS, whatever order the link had; an unknown code or a
 * repeat is dropped, and `x` is left out while no subject is chosen.
 */
export const EXAM_SUBJECT_CODES: Readonly<Record<ExamSubject, string>> = {
  'wiskunde-a': 'wa',
  'wiskunde-b': 'wb',
  natuurkunde: 'na',
  scheikunde: 'sk',
  biologie: 'bi',
};

/** The exam subjects of `codes`, in the order of EXAM_SUBJECTS, each once; anything else is dropped. */
export function decodeExtras(codes: string | null): ExamSubject[] {
  if (codes === null) return [];
  const given = new Set(codes.split('.'));
  return EXAM_SUBJECTS.filter((s) => given.has(EXAM_SUBJECT_CODES[s]));
}

export function encodeExtras(extras: Iterable<ExamSubject>): string {
  const chosen = new Set(extras);
  return EXAM_SUBJECTS.filter((s) => chosen.has(s))
    .map((s) => EXAM_SUBJECT_CODES[s])
    .join('.');
}

/** The subjects belong to havo and vwo: at a vmbo level `x` is not written. */
export function encodeSchoolHash(state: SchoolHashState): string {
  const parts = [`n=${state.level}`];
  if (state.profile) parts.push(`p=${state.profile}`);
  const x = isVmbo(state.level) ? '' : encodeExtras(state.extras);
  if (x) parts.push(`x=${x}`);
  if (state.goal) parts.push(`g=${encodeURIComponent(state.goal)}`);
  if (state.all) parts.push('a=1');
  if (state.lang) parts.push(`l=${state.lang}`);
  return `#${parts.join('&')}`;
}

/** Never throws: a level that does not parse falls back to the default, a profile that does not belong to the level to none. */
export function decodeSchoolHash(hash: unknown, knownIds: ReadonlySet<string>): SchoolHashState {
  const params = parseParams(hash) ?? new URLSearchParams();
  const n = params.get('n') ?? '';
  const level = (SCHOOL_LEVELS as readonly string[]).includes(n) ? (n as SchoolLevel) : DEFAULT_SCHOOL_LEVEL;
  const { goal, lang } = decodeShared(params, knownIds);
  return {
    level,
    profile: validProfile(level, params.get('p')),
    extras: isVmbo(level) ? [] : decodeExtras(params.get('x')),
    goal,
    all: params.get('a') === '1',
    lang,
  };
}

/** `g` and `l`: the two keys that mean the same on every page. */
function decodeShared(params: URLSearchParams, knownIds: ReadonlySet<string>): { goal: string | null; lang: Lang | null } {
  const g = params.get('g');
  const l = params.get('l') ?? '';
  return { goal: g !== null && knownIds.has(g) ? g : null, lang: (LANGS as readonly string[]).includes(l) ? (l as Lang) : null };
}

/**
 * What a link between a school page and a page for groep 6-8 carries: the profession and,
 * when it was chosen, the language. Without a `#`, so a link template can put its own
 * literal `#` in front.
 */
export function sharedFragment(goal: string | null, lang: Lang | null): string {
  return [goal && `g=${encodeURIComponent(goal)}`, lang && `l=${lang}`].filter(Boolean).join('&');
}
