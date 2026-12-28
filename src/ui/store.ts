import { batch, computed, effect, signal } from '@preact/signals';
import { PROFESSIONS, PROFESSION_IDS } from '../data/professions';
import { decodeHash, encodeHash, encodeSliders, hashHasSliders, hashHasViewMarker, langFragment, withViewMarker } from '../engine/hash';
import { evaluate, withSlider, type Evaluation } from '../engine/scoring';
import type { Lang, Sliders, SubjectId } from '../engine/types';
import { HTML_LANG, detectLang, t } from '../i18n';

/*
 * App state lives in signals and in the URL hash only.
 * Nothing is written to cookies, localStorage or any server.
 */

const initialHash = typeof location === 'undefined' ? '' : location.hash;
const initial = decodeHash(initialHash, PROFESSION_IDS);

export const sliders = signal<Sliders>(initial.sliders);
export const goal = signal<string | null>(initial.goal);
export const lang = signal<Lang>(
  initial.lang ?? detectLang(typeof navigator === 'undefined' ? undefined : navigator.languages),
);
/**
 * True once the language came from the link or from the language switch.
 * Only then is it written to the hash: a guessed browser language stays out of shared links.
 */
export const langChosen = signal<boolean>(initial.lang !== null);
/**
 * How this page load started. The page writes `s=` into its own address, so a reload,
 * a restored tab or a back/forward step also opens with grades in the hash: only a fresh
 * navigation means the grades came with a link. No Navigation Timing entry: assume not.
 */
function navigationType(): string | undefined {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') return undefined;
  return (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
}

/**
 * The grades on screen came from a link (`s=` in the hash), not from this user. A page
 * opened by the link to the other view with the view-switch marker (`v=1`) shows the
 * user's own grades: the link adds the marker only when they were not from a link.
 */
export const fromLink = signal<boolean>(
  hashHasSliders(initialHash) && navigationType() === 'navigate' && !hashHasViewMarker(initialHash),
);
/**
 * The notice that says so. It stays after the first press, when `fromLink` ends: the
 * other grades are still the link's, and nothing moves under the finger.
 */
export const linkNotice = signal<boolean>(fromLink.value);
/** The "How it works" dialog is open. Not part of the hash. */
export const aboutOpen = signal<boolean>(false);

export const evaluations = computed<ReadonlyMap<string, Evaluation>>(
  () => new Map(PROFESSIONS.map((p) => [p.id, evaluate(p, sliders.value)])),
);

/** The hash for the grades and the chosen language as they are now, with this profession. */
const hashWith = (id: string | null) =>
  encodeHash({ sliders: sliders.value, goal: id, lang: langChosen.value ? lang.value : null });

/** The hash this page writes for its state. */
export const stateHash = computed(() => hashWith(goal.value));

/**
 * `hash` as a link to the other page for groep 6-8 carries it: with the view-switch
 * marker while the grades are the user's own, so that page does not call them grades from
 * a link. While the notice is showing, no marker: it carries over.
 */
const forOtherView = (hash: string) => (fromLink.value ? hash : withViewMarker(hash));

/** The hash the link to the other view carries: this page's state. */
export const otherViewHash = computed(() => forOtherView(stateHash.value));

/** What a link to the path of one profession carries, without the `#`: this page's grades and language, and that profession. */
export const pathFragment = (id: string) => forOtherView(hashWith(id)).slice(1);

/** What a link between the pages for groep 6-8 and the school pages carries: the language, when it was chosen. */
export const linkFragment = computed(() => langFragment(langChosen.value ? lang.value : null));

// ── actions ────────────────────────────────────────────────────────────────

export function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function setSlider(subject: SubjectId, value: number): void {
  fromLink.value = false;
  readUpTo = Infinity;
  sliders.value = withSlider(sliders.value, subject, value);
}

export function setLang(l: Lang): void {
  batch(() => {
    lang.value = l;
    langChosen.value = true;
  });
}

export function dismissFromLink(): void {
  fromLink.value = false;
  linkNotice.value = false;
}

// ── side effects: document language and title, and the URL hash ───────────

/**
 * The four pages: the path page (index.html), all professions as cards (deuren.html), the
 * onderbouw view (onderbouw.html, which syncs its own hash in routeStore.ts) and the
 * bovenbouw view (bovenbouw.html, examStore.ts).
 */
export type View = 'path' | 'cards' | 'onderbouw' | 'bovenbouw';

/** The document title of a view in a language. */
export function pageTitle(view: View, l: Lang): string {
  if (view === 'cards') return `${t(l, 'app.title')} - ${t(l, 'nav.all')}`;
  if (view === 'onderbouw') return `${t(l, 'app.title')} - ${t(l, 'route.title')}`;
  if (view === 'bovenbouw') return `${t(l, 'app.title')} - ${t(l, 'exam.title')}`;
  return `${t(l, 'app.title')} · ${t(l, 'path.subtitle')}`;
}

/** Delay before the hash follows the grades: Safari limits how often replaceState may run. */
export const HASH_DELAY_MS = 150;

/** The hash follows the state after HASH_DELAY_MS; set by startSync. */
let writeSoon: () => void = () => {};
/** The hash is the state now; set by startSync. */
let write: () => void = () => {};

/** Before a link leaves the page: a press of the last moment is in the address too, so Back brings it back. */
export function writeHashNow(): void {
  write();
}

/**
 * The run of grades on screen, counted from 1. Every link pasted into the address of the
 * open path page starts a new one: its grades take the place of the ones before.
 *
 * The path page marks its history entries with the run and the place of the entry in the
 * history (history.state, "path 1 2"), no other data. Back and Forward inside a run change
 * the screen and keep the grades; into another run they bring back the grades of that run;
 * an entry without the mark is a link. Going back takes the older numbers again, and a new
 * entry drops the ones ahead of it, so no two runs in one tab's history share a number,
 * also after a reload.
 */
let run = 1;
let place = 1;
/**
 * The grades on screen may come from an old address: the page was opened, or a run it no
 * longer remembers entered, by a step in the history. An entry of the run further ahead
 * than this place may then have newer grades in its address. Infinity: the grades on
 * screen are the newest.
 */
let readUpTo = Infinity;

const entryMark = () => `path ${run} ${place}`;

/** The run and the place in an entry's mark, or null for an entry this page did not mark. */
function readMark(state: unknown): { run: number; place: number } | null {
  const m = typeof state === 'string' ? /^path (\d{1,9}) (\d{1,9})$/.exec(state) : null;
  return m && { run: Number(m[1]), place: Number(m[2]) };
}

/** Path page: show the path to a profession, or the picker (null), as a step the Back button undoes. */
export function showGoal(id: string | null): void {
  if (goal.value === id) return;
  try {
    // The entry being left gets the address as it is now, not as it was HASH_DELAY_MS ago.
    history.replaceState(entryMark(), '', stateHash.value);
    goal.value = id;
    place++;
    // Nothing is ahead of a new entry.
    readUpTo = Infinity;
    history.pushState(entryMark(), '', stateHash.value);
  } catch {
    // Safari throws when these run too often. The screen still changes, without a Back step.
    goal.value = id;
  }
}

let started = false;

export function startSync(view: 'path' | 'cards'): void {
  if (started) return;
  started = true;
  const opened = view === 'path' ? readMark(history.state) : null;
  if (opened) {
    ({ run, place } = opened);
    // After a reload this entry was the last one on screen; after a step in the history not surely.
    if (navigationType() === 'back_forward') readUpTo = place;
  }

  effect(() => {
    document.documentElement.lang = HTML_LANG[lang.value];
    document.title = pageTitle(view, lang.value);
  });

  // The first write also drops what the page does not write itself, such as the
  // view-switch marker, from the address.
  let timer: ReturnType<typeof setTimeout> | undefined;
  write = () => {
    clearTimeout(timer);
    const hash = stateHash.value;
    const mark: unknown = view === 'path' ? entryMark() : history.state;
    if (location.hash === hash && history.state === mark) return;
    try {
      history.replaceState(mark, '', hash);
    } catch {
      // Safari throws when replaceState runs too often. The page keeps working;
      // the address bar catches up on the next change.
    }
  };
  writeSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(write, HASH_DELAY_MS);
  };
  effect(() => {
    void stateHash.value;
    writeSoon();
  });

  // What each run had on screen when it was left: an older entry of the run than the last
  // one may still have earlier grades in its address.
  const now = () => ({
    sliders: sliders.value,
    lang: lang.value,
    langChosen: langChosen.value,
    fromLink: fromLink.value,
    linkNotice: linkNotice.value,
  });
  const leftWith = new Map<number, ReturnType<typeof now>>();

  window.addEventListener('hashchange', () => {
    const d = decodeHash(location.hash, PROFESSION_IDS);
    const takeLang = () => {
      if (!d.lang) return;
      lang.value = d.lang;
      langChosen.value = true;
    };
    if (view === 'path') {
      const to = readMark(history.state);
      // The entry gets its mark, and its address the grades on screen, in every case.
      writeSoon();
      if (to?.run === run) {
        // Back or Forward between screens of the same run: the grades and the language
        // stay as they are now, unless the entry is newer than what is on screen.
        const newer = to.place > readUpTo;
        place = to.place;
        batch(() => {
          goal.value = d.goal;
          if (!newer) return;
          readUpTo = place;
          sliders.value = d.sliders;
          if (!langChosen.value) takeLang();
        });
        return;
      }
      if (readUpTo === Infinity) leftWith.set(run, now());
      else leftWith.delete(run);
      if (to) {
        ({ run, place } = to);
        const left = leftWith.get(run);
        readUpTo = left ? Infinity : place;
        batch(() => {
          goal.value = d.goal;
          sliders.value = left?.sliders ?? d.sliders;
          fromLink.value = left?.fromLink ?? false;
          linkNotice.value = left?.linkNotice ?? false;
          if (left) {
            lang.value = left.lang;
            langChosen.value = left.langChosen;
          } else takeLang();
        });
        return;
      }
      run++;
      place++;
      readUpTo = Infinity;
    }
    const changed = encodeSliders(d.sliders) !== encodeSliders(sliders.value);
    batch(() => {
      // Grades from a pasted link, or on the page with all professions also from a step
      // in the history: say where they came from. The default grades came from nowhere.
      if (changed) fromLink.value = linkNotice.value = hashHasSliders(location.hash);
      sliders.value = d.sliders;
      goal.value = d.goal;
      takeLang();
    });
  });
}
