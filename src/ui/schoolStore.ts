import { batch, computed, signal } from '@preact/signals';
import { PROFESSIONS, PROFESSION_IDS } from '../data/professions';
import { decodeSchoolHash, encodeSchoolHash } from '../engine/hash';
import { isVmbo, validProfile } from '../engine/route';
import { EXAM_SUBJECTS, type ExamSubject, type SchoolLevel, type SchoolProfile } from '../engine/types';
import { wayOf, type Way } from '../engine/way';
import { choseNow, pushScreen, startHistory } from './pageHistory';
import { goal, hashLang, lang, langChosen, startTitle, takeLang } from './store';

/*
 * State of the two school pages (onderbouw.html, bovenbouw.html): the school level, the
 * profile, on the bovenbouw page the exam subjects on top of it, and whether the view with
 * all professions shows, in signals and in the URL hash only (`#n=vwo&p=ng&x=wb.na&g=arts`,
 * see engine/hash.ts). The chosen profession, the language and the "How it works" flag are
 * the ones in store.ts. Nothing is written to cookies, storage or any server.
 */

export type SchoolPage = 'onderbouw' | 'bovenbouw';

const initial = decodeSchoolHash(typeof location === 'undefined' ? '' : location.hash, PROFESSION_IDS);

/** The bovenbouw page: it asks for the exam subjects too. Set once, by startSchoolSync. */
export const withSubjects = signal(false);
export const level = signal<SchoolLevel>(initial.level);
export const profile = signal<SchoolProfile | null>(initial.profile);
/** The exam subjects on top of the profile, in the order of EXAM_SUBJECTS, each once. */
export const extras = signal<readonly ExamSubject[]>(initial.extras);
/** The view with all professions, instead of the picker or the way. */
export const all = signal<boolean>(initial.all);

/** The way to every profession, with the choices as they are now. */
export const ways = computed<ReadonlyMap<string, Way>>(() => {
  const subjects = withSubjects.value ? new Set(extras.value) : null;
  return new Map(PROFESSIONS.map((p) => [p.id, wayOf(p, level.value, profile.value, subjects)]));
});

/** How many professions fit now. */
export const fitting = computed(() => [...ways.value.values()].filter((w) => w.fits).length);

/** The two families of levels that share their profiles: vmbo (bb/kb, gl/tl) and havo/vwo. */
type Family = 'vmbo' | 'havovwo';

const familyOf = (l: SchoolLevel): Family => (isVmbo(l) ? 'vmbo' : 'havovwo');

/**
 * The last profile chosen in each family, in memory only (not in the hash, not in
 * storage), so that moving through the level row with the arrow keys, which changes
 * the level on every step, does not lose a havo/vwo profile while it passes vmbo.
 */
export const lastProfile = signal<Readonly<Record<Family, SchoolProfile | null>>>({
  vmbo: null,
  havovwo: null,
  [familyOf(initial.level)]: initial.profile,
});

function remember(l: SchoolLevel, p: SchoolProfile | null): void {
  lastProfile.value = { ...lastProfile.value, [familyOf(l)]: p };
}

/**
 * A new level of the same family keeps the profile (havo <-> vwo, bb/kb <-> gl/tl);
 * a level of the other family brings back the last profile chosen there, or none.
 */
export function setLevel(next: SchoolLevel): void {
  choseNow();
  batch(() => {
    const same = familyOf(next) === familyOf(level.value);
    level.value = next;
    profile.value = validProfile(next, same ? profile.value : lastProfile.value[familyOf(next)]);
  });
}

export function setProfile(next: SchoolProfile | null): void {
  choseNow();
  batch(() => {
    profile.value = validProfile(level.value, next);
    remember(level.value, profile.value);
  });
}

/** The subjects stay in memory while the level row passes a vmbo level, where they count for nothing. */
export function setExtra(subject: ExamSubject, on: boolean): void {
  choseNow();
  const chosen = new Set(extras.value);
  if (on) chosen.add(subject);
  else chosen.delete(subject);
  extras.value = EXAM_SUBJECTS.filter((s) => chosen.has(s));
}

const hashWith = (subjects: readonly ExamSubject[]) =>
  encodeSchoolHash({ level: level.value, profile: profile.value, extras: subjects, goal: goal.value, all: all.value, lang: hashLang.value });

/** The hash this page writes for its state. */
export const schoolHash = computed(() => hashWith(withSubjects.value ? extras.value : []));

/** What the link to the other school page carries, without the `#`: this state, but not the subjects, which only the bovenbouw page has. */
export const schoolFragment = computed(() => hashWith([]).slice(1));

/** Shows the way to a profession, or the picker (null), as a step the Back button undoes. */
export function showWay(id: string | null): void {
  if (goal.value === id && !all.value) return;
  pushScreen(schoolHash, () => {
    goal.value = id;
    all.value = false;
  });
}

/** Shows the view with all professions, or leaves it for the way or the picker. */
export function showAll(on: boolean): void {
  if (all.value !== on) pushScreen(schoolHash, () => (all.value = on));
}

export function startSchoolSync(page: SchoolPage): void {
  withSubjects.value = page === 'bovenbouw';
  startTitle(page);
  startHistory({
    hash: schoolHash,
    showScreen: (hash) => {
      const d = decodeSchoolHash(hash, PROFESSION_IDS);
      goal.value = d.goal;
      all.value = d.all;
    },
    read: (hash) => {
      const d = decodeSchoolHash(hash, PROFESSION_IDS);
      level.value = d.level;
      profile.value = d.profile;
      remember(d.level, d.profile);
      extras.value = d.extras;
      takeLang(d.lang);
    },
    now: () => ({
      level: level.value,
      profile: profile.value,
      extras: extras.value,
      lastProfile: lastProfile.value,
      lang: lang.value,
      langChosen: langChosen.value,
    }),
    restore: (own) => {
      level.value = own.level;
      profile.value = own.profile;
      extras.value = own.extras;
      lastProfile.value = own.lastProfile;
      lang.value = own.lang;
      langChosen.value = own.langChosen;
    },
  });
}
