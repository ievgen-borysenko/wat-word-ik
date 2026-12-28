import { batch, computed, effect, signal } from '@preact/signals';
import { PROFESSIONS, PROFESSION_IDS } from '../data/professions';
import { decodeHash, encodeHash, encodeSliders, hashHasSliders, hashHasViewMarker, sharedFragment, withViewMarker } from '../engine/hash';
import { evaluate, withSlider, type Evaluation } from '../engine/scoring';
import type { Lang, Sliders, SubjectId } from '../engine/types';
import { HTML_LANG, detectLang, t } from '../i18n';
import { choseNow, navigationType, pushScreen, startHistory } from './pageHistory';

/*
 * App state lives in signals and in the URL hash only.
 * Nothing is written to cookies, localStorage or any server.
 *
 * Here: the language and the chosen profession, which every page has, and the grades of
 * the two pages for groep 6-8. The state of the school pages is in schoolStore.ts.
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

/** The language as the address has it: only when it was chosen. */
export const hashLang = computed(() => (langChosen.value ? lang.value : null));

/** The hash for the grades and the chosen language as they are now, with this profession. */
const hashWith = (id: string | null) => encodeHash({ sliders: sliders.value, goal: id, lang: hashLang.value });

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

/** What a link between the pages for groep 6-8 and the school pages carries: the profession, and the language when it was chosen. */
export const linkFragment = computed(() => sharedFragment(goal.value, hashLang.value));

// ── actions ────────────────────────────────────────────────────────────────

export function setSlider(subject: SubjectId, value: number): void {
  fromLink.value = false;
  choseNow();
  sliders.value = withSlider(sliders.value, subject, value);
}

export function setLang(l: Lang): void {
  batch(() => {
    lang.value = l;
    langChosen.value = true;
  });
}

/** The language of an address, when it has one. */
export function takeLang(l: Lang | null): void {
  if (l) setLang(l);
}

export function dismissFromLink(): void {
  fromLink.value = false;
  linkNotice.value = false;
}

/** Path page: show the path to a profession, or the picker (null), as a step the Back button undoes. */
export function showGoal(id: string | null): void {
  if (goal.value !== id) pushScreen(stateHash, () => (goal.value = id));
}

// ── side effects: document language and title, and the URL hash ───────────

/**
 * The four pages: the path page (index.html), all professions as cards (deuren.html), the
 * onderbouw page (onderbouw.html) and the bovenbouw page (bovenbouw.html).
 */
export type View = 'path' | 'cards' | 'onderbouw' | 'bovenbouw';

/** The document title of a view in a language. */
export function pageTitle(view: View, l: Lang): string {
  if (view === 'cards') return `${t(l, 'app.title')} - ${t(l, 'nav.all')}`;
  if (view === 'onderbouw') return `${t(l, 'app.title')} - ${t(l, 'onderbouw.title')}`;
  if (view === 'bovenbouw') return `${t(l, 'app.title')} - ${t(l, 'bovenbouw.title')}`;
  return `${t(l, 'app.title')} · ${t(l, 'path.subtitle')}`;
}

/** The language and the title of the document follow the language switch. */
export function startTitle(view: View): void {
  effect(() => {
    document.documentElement.lang = HTML_LANG[lang.value];
    document.title = pageTitle(view, lang.value);
  });
}

export function startSync(view: 'path' | 'cards'): void {
  startTitle(view);
  startHistory({
    hash: stateHash,
    showScreen: (hash) => (goal.value = decodeHash(hash, PROFESSION_IDS).goal),
    read: (hash, from) => {
      const d = decodeHash(hash, PROFESSION_IDS);
      if (from === 'step') dismissFromLink();
      else if (from === 'link' && encodeSliders(d.sliders) !== encodeSliders(sliders.value)) {
        // Grades from a pasted link: say where they came from. The default grades came from nowhere.
        fromLink.value = linkNotice.value = hashHasSliders(hash);
      }
      sliders.value = d.sliders;
      takeLang(d.lang);
    },
    now: () => ({
      sliders: sliders.value,
      lang: lang.value,
      langChosen: langChosen.value,
      fromLink: fromLink.value,
      linkNotice: linkNotice.value,
    }),
    restore: (own) => {
      sliders.value = own.sliders;
      lang.value = own.lang;
      langChosen.value = own.langChosen;
      fromLink.value = own.fromLink;
      linkNotice.value = own.linkNotice;
    },
  });
}
