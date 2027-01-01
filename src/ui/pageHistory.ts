import { batch, effect, type ReadonlySignal } from '@preact/signals';

/*
 * The address of a page follows its state, and Back and Forward move between its screens
 * without losing what the child chose since. Used by every page; what the state is, and how
 * an address is read, is in store.ts and schoolStore.ts.
 */

/** Delay before the hash follows the state: Safari limits how often replaceState may run. */
export const HASH_DELAY_MS = 150;

/**
 * How this page load started. The page writes its state into its own address, so a reload,
 * a restored tab or a back/forward step also opens with a full hash: only a fresh
 * navigation means the state came with a link. No Navigation Timing entry: assume not.
 */
export function navigationType(): string | undefined {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') return undefined;
  return (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
}

/** What a page tells about its state. `Own` is what the child chose: the grades, or the level and the profile. */
export interface PageState<Own> {
  /** The hash of the state now. */
  readonly hash: ReadonlySignal<string>;
  /** Shows the screen that an address names, and leaves the child's choices as they are. */
  readonly showScreen: (hash: string) => void;
  /**
   * Takes the child's choices from an address: of a `link` pasted into the open page, of a
   * `step` in the history to choices the page no longer remembers, or of an entry with
   * `newer` choices than the ones on screen.
   */
  readonly read: (hash: string, from: 'link' | 'step' | 'newer') => void;
  readonly now: () => Own;
  readonly restore: (own: Own) => void;
}

/** The hash is the state now; set by startHistory. */
let write: () => void = () => {};

/** Before a link leaves the page: a press of the last moment is in the address too, so Back brings it back. */
export function writeHashNow(): void {
  write();
}

/**
 * The run of choices on screen, counted from 1. Every link pasted into the address of an
 * open page starts a new one: its choices take the place of the ones before.
 *
 * The page marks its history entries with the run and the place of the entry in the
 * history (history.state, "path 1 2"), no other data. Back and Forward inside a run change
 * the screen and keep the choices; into another run they bring back the choices of that run;
 * an entry without the mark is a link. Going back takes the older numbers again, and a new
 * entry drops the ones ahead of it, so no two runs in one tab's history share a number,
 * also after a reload.
 */
let run = 1;
let place = 1;
/**
 * The choices on screen may come from an old address: the page was opened, or a run it no
 * longer remembers entered, by a step in the history. An entry of the run further ahead
 * than this place may then have newer choices in its address. Infinity: the choices on
 * screen are the newest.
 */
let readUpTo = Infinity;

const entryMark = () => `path ${run} ${place}`;

/** The run and the place in an entry's mark, or null for an entry this page did not mark. */
function readMark(state: unknown): { run: number; place: number } | null {
  const m = typeof state === 'string' ? /^path (\d{1,9}) (\d{1,9})$/.exec(state) : null;
  return m && { run: Number(m[1]), place: Number(m[2]) };
}

/** The child just made a choice: what is on screen is the newest. */
export function choseNow(): void {
  readUpTo = Infinity;
}

/** Changes the screen with `change`, as a step the Back button undoes. `hash` follows the change. */
export function pushScreen(hash: ReadonlySignal<string>, change: () => void): void {
  try {
    // The entry being left gets the address as it is now, not as it was HASH_DELAY_MS ago.
    history.replaceState(entryMark(), '', hash.value);
    batch(change);
    place++;
    // Nothing is ahead of a new entry.
    readUpTo = Infinity;
    history.pushState(entryMark(), '', hash.value);
  } catch {
    // Safari throws when these run too often. The screen still changes, without a Back step.
    batch(change);
  }
}

let started = false;

/** Starts the sync of a page. */
export function startHistory<Own>(page: PageState<Own>): void {
  if (started) return;
  started = true;
  const opened = readMark(history.state);
  if (opened) {
    ({ run, place } = opened);
    // After a reload this entry was the last one on screen; after a step in the history not surely.
    if (navigationType() === 'back_forward') readUpTo = place;
  }

  // The first write also drops what the page does not write itself, such as the
  // view-switch marker and the keys of other pages, from the address.
  let timer: ReturnType<typeof setTimeout> | undefined;
  write = () => {
    clearTimeout(timer);
    const hash = page.hash.value;
    const mark = entryMark();
    if (location.hash === hash && history.state === mark) return;
    try {
      history.replaceState(mark, '', hash);
    } catch {
      // Safari throws when replaceState runs too often. The page keeps working;
      // the address bar catches up on the next change.
    }
  };
  const writeSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(write, HASH_DELAY_MS);
  };
  effect(() => {
    void page.hash.value;
    writeSoon();
  });

  // What each run had on screen when it was left: an older entry of the run than the last
  // one may still have earlier choices in its address.
  const leftWith = new Map<number, Own>();

  window.addEventListener('hashchange', () => {
    const { hash } = location;
    const to = readMark(history.state);
    // The entry gets its mark, and its address the choices on screen, in every case.
    writeSoon();
    if (to?.run === run) {
      // Back or Forward between screens of the same run: the choices and the language
      // stay as they are now, unless the entry is newer than what is on screen.
      const newer = to.place > readUpTo;
      place = to.place;
      if (newer) readUpTo = place;
      batch(() => {
        page.showScreen(hash);
        if (newer) page.read(hash, 'newer');
      });
      return;
    }
    if (readUpTo === Infinity) leftWith.set(run, page.now());
    else leftWith.delete(run);
    if (to) {
      ({ run, place } = to);
      const left = leftWith.get(run);
      readUpTo = left ? Infinity : place;
      batch(() => {
        page.showScreen(hash);
        if (left) page.restore(left);
        else page.read(hash, 'step');
      });
      return;
    }
    run++;
    place++;
    readUpTo = Infinity;
    batch(() => {
      page.showScreen(hash);
      page.read(hash, 'link');
    });
  });
}
