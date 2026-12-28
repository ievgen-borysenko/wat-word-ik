import { batch, computed, effect, signal } from '@preact/signals';
import { PROFESSIONS, PROFESSION_IDS } from '../data/professions';
import { decodeHash, encodeHash, encodeSliders, hashHasSliders, hashHasViewMarker, langFragment, withViewMarker } from '../engine/hash';
import { evaluate, plusOne, uniformSliders, withSlider, type Evaluation } from '../engine/scoring';
import { SUBJECT_IDS, type Lang, type Profession, type Sliders, type SubjectId } from '../engine/types';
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
function freshNavigation(): boolean {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') return false;
  const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  return entry?.type === 'navigate';
}

/**
 * The grades on screen came from a link (`s=` in the hash), not from this user. A page
 * opened by the link to the other view with the view-switch marker (`v=1`) shows the
 * user's own grades: the link adds the marker only when they were not from a link.
 */
export const fromLink = signal<boolean>(
  hashHasSliders(initialHash) && freshNavigation() && !hashHasViewMarker(initialHash),
);
/**
 * The "drag me" hint, on the slider dragHintSubject names: shown on a page that opened
 * without grades in its address, until the first slider move or preset of this page
 * load. Nothing remembers it: the next page load starts over.
 */
export const dragHint = signal<boolean>(!hashHasSliders(initialHash));

/** How many sliders from the top the hint may go to: all of them in view on a 390x844 phone. */
const HINT_SLIDERS = 3;

/**
 * The slider for the "drag me" hint: the first of the top sliders whose +1 opens a door,
 * so the first move it asks for opens one; else the first slider.
 */
export function dragHintSubjectFor(s: Sliders): SubjectId {
  return SUBJECT_IDS.slice(0, HINT_SLIDERS).find((id) => plusOne(PROFESSIONS, s, id).length > 0) ?? SUBJECT_IDS[0];
}

/**
 * The hint's slider, decided once per page load from the grades it opened with. It never
 * moves while it shows, and the first slider move or preset hides it.
 */
export const dragHintSubject: SubjectId = dragHintSubjectFor(initial.sliders);
/** Profession whose card is open. Not part of the hash. */
export const selected = signal<string | null>(null);
/** The "How it works" dialog is open. Not part of the hash. */
export const aboutOpen = signal<boolean>(false);

export const evaluations = computed<ReadonlyMap<string, Evaluation>>(
  () => new Map(PROFESSIONS.map((p) => [p.id, evaluate(p, sliders.value)])),
);

/** The hash this page writes for its state. */
export const stateHash = computed(() =>
  encodeHash({ sliders: sliders.value, goal: goal.value, lang: langChosen.value ? lang.value : null }),
);

/**
 * The hash the link to the other view carries: this page's state, plus the view-switch
 * marker while the grades are the user's own, so the other view does not call them
 * grades from a link. While the notice is showing, no marker: it carries over.
 */
export const otherViewHash = computed(() => (fromLink.value ? stateHash.value : withViewMarker(stateHash.value)));

/** What a link between the pages for groep 6-8 and the school pages carries: the language, when it was chosen. */
export const linkFragment = computed(() => langFragment(langChosen.value ? lang.value : null));

export const plusOneBySubject = computed<Readonly<Record<SubjectId, Profession[]>>>(() => {
  const s = sliders.value;
  return Object.fromEntries(SUBJECT_IDS.map((id) => [id, plusOne(PROFESSIONS, s, id)])) as Record<
    SubjectId,
    Profession[]
  >;
});

// ── actions ────────────────────────────────────────────────────────────────

let animation: ReturnType<typeof setInterval> | undefined;
/** The grade a running preset is moving every slider to, or null. */
let animationTarget: number | null = null;

function stopAnimation(): void {
  if (animation !== undefined) {
    clearInterval(animation);
    animation = undefined;
  }
  animationTarget = null;
}

export function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function setSlider(subject: SubjectId, value: number): void {
  stopAnimation();
  fromLink.value = false;
  dragHint.value = false;
  sliders.value = withSlider(sliders.value, subject, value);
}

/** What a slider touch changed, to put back if the touch turns out to be a scroll. */
export interface TouchStart {
  readonly value: number;
  readonly fromLink: boolean;
  readonly dragHint: boolean;
  /** The target of a preset still moving the sliders when the touch began, or null. */
  readonly preset: number | null;
}

export function touchStartOf(subject: SubjectId): TouchStart {
  return { value: sliders.value[subject], fromLink: fromLink.value, dragHint: dragHint.value, preset: animationTarget };
}

/**
 * Undo a touch on a slider that the browser took over as a scroll (pointercancel): a
 * finger that lands on the track sets the grade at once, before anyone knows it is a
 * swipe up or down the panel. A preset that the touch stopped carries on.
 */
export function undoTouch(subject: SubjectId, start: TouchStart): void {
  batch(() => {
    sliders.value = withSlider(sliders.value, subject, start.value);
    fromLink.value = start.fromLink;
    dragHint.value = start.dragHint;
  });
  if (start.preset !== null && animation === undefined) applyPreset(start.preset);
}

/** Move every slider to `target`, one step at a time so the doors visibly react. */
export function applyPreset(target: number): void {
  stopAnimation();
  fromLink.value = false;
  dragHint.value = false;
  const end = uniformSliders(target);
  if (reducedMotion()) {
    sliders.value = end;
    return;
  }
  animationTarget = target;
  animation = setInterval(() => {
    const cur = sliders.value;
    let done = true;
    const next = {} as Record<SubjectId, number>;
    for (const s of SUBJECT_IDS) {
      const v = cur[s];
      const want = end[s];
      next[s] = v === want ? v : v + Math.sign(want - v);
      if (next[s] !== want) done = false;
    }
    sliders.value = next;
    if (done) stopAnimation();
  }, 70);
}

export function toggleGoal(id: string): void {
  goal.value = goal.value === id ? null : id;
}

export function setLang(l: Lang): void {
  batch(() => {
    lang.value = l;
    langChosen.value = true;
  });
}

export function dismissFromLink(): void {
  fromLink.value = false;
}

// ── side effects: document language and title, and the URL hash ───────────

/**
 * The four pages: the path page (index.html), the doors view (deuren.html), the
 * onderbouw view (onderbouw.html, which syncs its own hash in routeStore.ts) and the
 * bovenbouw view (bovenbouw.html, examStore.ts).
 */
export type View = 'path' | 'doors' | 'onderbouw' | 'bovenbouw';

/** The document title of a view in a language. */
export function pageTitle(view: View, l: Lang): string {
  if (view === 'doors') return `${t(l, 'app.title')} - ${t(l, 'doors.title')}`;
  if (view === 'onderbouw') return `${t(l, 'app.title')} - ${t(l, 'route.title')}`;
  if (view === 'bovenbouw') return `${t(l, 'app.title')} - ${t(l, 'exam.title')}`;
  return `${t(l, 'app.title')} · ${t(l, 'path.subtitle')}`;
}

/** Delay before the hash follows the sliders: Safari limits how often replaceState may run. */
export const HASH_DELAY_MS = 150;

/** The hash follows the state after HASH_DELAY_MS; set by startSync. */
let writeSoon: () => void = () => {};

/**
 * The run of grades on screen, counted from 1. Every link pasted into the address of the
 * open path page starts a new one: its grades take the place of the ones before.
 *
 * The path page marks its history entries with the run (history.state, "path 1"), no
 * other data. Back and Forward inside a run change the screen and keep the grades; into
 * another run they bring back the grades of that run; an entry without the mark is a link.
 * Going back takes the older number again, and a new entry drops the ones ahead of it, so
 * no two runs in one tab's history share a number, also after a reload.
 */
export const gradesRun = signal<number>(1);

const entryMark = () => `path ${gradesRun.value}`;

/** The run in an entry's mark, or null for an entry this page did not mark. */
function markedRun(state: unknown): number | null {
  const n = typeof state === 'string' ? /^path (\d{1,9})$/.exec(state)?.[1] : undefined;
  return n === undefined ? null : Number(n);
}

/** Path page: show the path to a profession, or the picker (null), as a step the Back button undoes. */
export function showGoal(id: string | null): void {
  if (goal.value === id) return;
  try {
    // The entry being left gets the address as it is now, not as it was HASH_DELAY_MS ago.
    history.replaceState(entryMark(), '', stateHash.value);
    goal.value = id;
    history.pushState(entryMark(), '', stateHash.value);
  } catch {
    // Safari throws when these run too often. The screen still changes, without a Back step.
    goal.value = id;
  }
}

let started = false;

export function startSync(view: 'path' | 'doors'): void {
  if (started) return;
  started = true;
  if (view === 'path') gradesRun.value = markedRun(history.state) ?? 1;

  effect(() => {
    document.documentElement.lang = HTML_LANG[lang.value];
    document.title = pageTitle(view, lang.value);
  });

  // The first write also drops what the page does not write itself, such as the
  // view-switch marker, from the address.
  let timer: ReturnType<typeof setTimeout> | undefined;
  writeSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const hash = stateHash.value;
      const mark: unknown = view === 'path' ? entryMark() : history.state;
      if (location.hash === hash && history.state === mark) return;
      try {
        history.replaceState(mark, '', hash);
      } catch {
        // Safari throws when replaceState runs too often. The page keeps working;
        // the address bar catches up on the next change.
      }
    }, HASH_DELAY_MS);
  };
  effect(() => {
    void stateHash.value;
    writeSoon();
  });

  // The grades each run had when it was left: an older entry of the run than the last one
  // may still have earlier grades in its address.
  const leftWith = new Map<number, Sliders>();

  window.addEventListener('hashchange', () => {
    const d = decodeHash(location.hash, PROFESSION_IDS);
    if (view === 'path') {
      const now = gradesRun.value;
      const run = markedRun(history.state);
      // The entry gets its mark, and its address the grades on screen, in every case.
      writeSoon();
      if (run === now) {
        // Back or Forward between screens of the same run: the grades and the language
        // stay as they are now.
        goal.value = d.goal;
        return;
      }
      leftWith.set(now, sliders.value);
      gradesRun.value = run ?? now + 1;
      if (run !== null) {
        batch(() => {
          fromLink.value = false;
          sliders.value = leftWith.get(run) ?? d.sliders;
          goal.value = d.goal;
          if (d.lang) {
            lang.value = d.lang;
            langChosen.value = true;
          }
        });
        return;
      }
    }
    const changed = encodeSliders(d.sliders) !== encodeSliders(sliders.value);
    stopAnimation();
    batch(() => {
      dragHint.value = false;
      // Grades from a pasted link or a back/forward step: say where they came from.
      if (changed && hashHasSliders(location.hash)) fromLink.value = true;
      sliders.value = d.sliders;
      goal.value = d.goal;
      if (d.lang) {
        lang.value = d.lang;
        langChosen.value = true;
      }
    });
  });
}
