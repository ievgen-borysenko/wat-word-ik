import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SUBJECT_IDS } from '../engine/types';

/*
 * The store reads location, history, document and window. Tests run in Node, so each test
 * loads a fresh copy of the module against small stand-ins for those globals.
 */

interface LoadOptions {
  readonly languages?: readonly string[];
  readonly reducedMotion?: boolean;
  readonly replaceThrows?: boolean;
  /** Navigation Timing type of this page load; null = no entry. */
  readonly navigation?: string | null;
  /** history.state of the entry the page opens in, as after a reload. */
  readonly state?: string;
  /** The whole session history the page opens in, and the entry on screen (from 0). */
  readonly entries?: readonly { readonly state: string; readonly hash: string }[];
  readonly at?: number;
  /** Which page runs the store; the path page by default. */
  readonly view?: 'path' | 'cards';
}

async function load(hash = '', options: LoadOptions = {}) {
  vi.resetModules();
  // The session history: the entries with their state and hash, and the one on screen.
  const entries: { state: unknown; hash: string }[] = (options.entries ?? [{ state: options.state ?? null, hash }]).map((e) => ({ ...e }));
  let at = options.at ?? 0;
  const loc = { hash: entries[at]!.hash };
  const show = () => {
    history.state = entries[at]!.state;
    loc.hash = entries[at]!.hash;
  };
  const replaceState = vi.fn((state: unknown, _title: string, url: string) => {
    if (options.replaceThrows) throw new Error('SecurityError: too many calls to replaceState');
    entries[at] = { state, hash: url };
    show();
  });
  const pushState = vi.fn((state: unknown, _title: string, url: string) => {
    entries.splice(++at, Infinity, { state, hash: url });
    show();
  });
  const history = { state: entries[at]!.state, replaceState, pushState };
  const win = new EventTarget();
  vi.stubGlobal('location', loc);
  vi.stubGlobal('history', history);
  const doc = { documentElement: { lang: '' }, title: '' };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', win);
  vi.stubGlobal('navigator', { languages: options.languages ?? ['de-DE'] });
  vi.stubGlobal('matchMedia', () => ({ matches: options.reducedMotion ?? false }));
  const navigation = options.navigation === undefined ? 'navigate' : options.navigation;
  const real = globalThis.performance;
  vi.stubGlobal('performance', {
    now: () => real.now(),
    getEntriesByType: (kind: string) => (kind === 'navigation' && navigation !== null ? [{ type: navigation }] : []),
  });
  const store = { ...(await import('./store')), ...(await import('./pageHistory')) };
  store.startSync(options.view ?? 'path');
  const navigate = (next: string) => {
    entries.splice(++at, Infinity, { state: null, hash: next });
    show();
    win.dispatchEvent(new Event('hashchange'));
  };
  /** The Back (-1) or Forward (1) button, or several steps at once. */
  const go = (by: number) => {
    at += by;
    show();
    win.dispatchEvent(new Event('hashchange'));
  };
  return { store, loc, doc, replaceState, pushState, entries, navigate, go };
}

const uniform = (v: number) => Object.fromEntries(SUBJECT_IDS.map((s) => [s, v]));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('hash write', () => {
  it('is debounced: one replaceState after the grades rest', async () => {
    const { store, replaceState, loc } = await load('');
    expect(replaceState).not.toHaveBeenCalled();
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(loc.hash).toBe('#s=6666666666');

    store.setSlider('wiskunde', 7);
    vi.advanceTimersByTime(100);
    store.setSlider('wiskunde', 8);
    vi.advanceTimersByTime(100);
    store.setSlider('kunst', 1);
    vi.advanceTimersByTime(store.HASH_DELAY_MS - 1);
    expect(replaceState).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(replaceState).toHaveBeenCalledTimes(2);
    expect(loc.hash).toBe('#s=8666666661');
  });

  it('is done at once when a link leaves the page, and not again', async () => {
    const { store, replaceState, loc } = await load('');
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    store.setSlider('kunst', 9);
    store.writeHashNow();
    expect(loc.hash).toBe('#s=6666666669');
    vi.advanceTimersByTime(1000);
    expect(replaceState).toHaveBeenCalledTimes(2);
  });

  it('keeps working when replaceState throws (Safari rate limit)', async () => {
    const { store, replaceState } = await load('', { replaceThrows: true });
    expect(() => vi.advanceTimersByTime(store.HASH_DELAY_MS)).not.toThrow();
    expect(replaceState).toHaveBeenCalledTimes(1);
    store.setSlider('wiskunde', 9);
    expect(() => vi.advanceTimersByTime(store.HASH_DELAY_MS)).not.toThrow();
    expect(store.sliders.value.wiskunde).toBe(9);
  });
});

describe('language in the hash', () => {
  it('a guessed browser language is used but not written to the hash', async () => {
    const { store, loc } = await load('#s=6666666666', { languages: ['uk-UA'] });
    expect(store.lang.value).toBe('ua');
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(loc.hash).toBe('#s=6666666666');
  });

  it('is written once the user picks a language', async () => {
    const { store, loc } = await load('');
    store.setLang('nl');
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(loc.hash).toBe('#s=6666666666&l=nl');
  });

  it('a language that came with the link stays in the hash', async () => {
    const { store, loc } = await load('#s=6666666666&l=ua', { languages: ['en'] });
    expect(store.lang.value).toBe('ua');
    store.setSlider('engels', 7);
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(loc.hash).toBe('#s=6666676666&l=ua');
  });
});

describe('the path page: a profession and Back', () => {
  it('choosing a profession is a history step, with the grades as they are now in both entries', async () => {
    const { store, loc, entries, pushState } = await load('');
    store.setSlider('kunst', 9);
    store.showGoal('kok');
    expect(store.goal.value).toBe('kok');
    expect(pushState).toHaveBeenCalledTimes(1);
    expect(entries.map((e) => e.hash)).toEqual(['#s=6666666669', '#s=6666666669&g=kok']);
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(loc.hash).toBe('#s=6666666669&g=kok');
    // The same profession again is no step.
    store.showGoal('kok');
    expect(pushState).toHaveBeenCalledTimes(1);
  });

  it('Back goes to the picker and keeps the grades and the language set since; Forward too', async () => {
    const { store, loc, go } = await load('#s=5555555555&l=nl');
    store.showGoal('kok');
    store.setSlider('kunst', 8);
    store.setLang('ua');
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    go(-1);
    expect(store.goal.value).toBeNull();
    expect(store.sliders.value).toEqual({ ...uniform(5), kunst: 8 });
    expect(store.lang.value).toBe('ua');
    expect(store.fromLink.value).toBe(false);
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(loc.hash).toBe('#s=5555555558&l=ua');
    store.setSlider('kunst', 7);
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    go(1);
    expect(store.goal.value).toBe('kok');
    expect(store.sliders.value.kunst).toBe(7);
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(loc.hash).toBe('#s=5555555557&g=kok&l=ua');
  });

  it('a link pasted into the address still brings its own grades', async () => {
    const { store, navigate } = await load('');
    store.showGoal('kok');
    navigate('#s=8888888888&g=arts');
    expect(store.goal.value).toBe('arts');
    expect(store.sliders.value).toEqual(uniform(8));
    expect(store.fromLink.value).toBe(true);
  });

  it('Back from a pasted link brings back the grades from before it, and leaves that address alone', async () => {
    const { store, loc, entries, navigate, go } = await load('#l=nl');
    store.showGoal('kok');
    store.setSlider('scheikunde', 7);
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    navigate('#s=8888888888&g=arts&l=nl');
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    store.setSlider('scheikunde', 9);
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    go(-1);
    expect(store.goal.value).toBe('kok');
    expect(store.sliders.value).toEqual({ ...uniform(6), scheikunde: 7 });
    expect(store.fromLink.value).toBe(false);
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(loc.hash).toBe('#s=6676666666&g=kok&l=nl');
    // Forward: the link's grades, with the press made there.
    go(1);
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(loc.hash).toBe('#s=8898888888&g=arts&l=nl');
    // The marks hold two numbers and nothing else.
    expect(entries.map((e) => e.state)).toEqual(['path 1 1', 'path 1 2', 'path 2 3']);
  });

  it('two steps back over a link at once keep the last grades from before it', async () => {
    const { store, loc, navigate, go } = await load('');
    store.showGoal('kok');
    store.setSlider('kunst', 9);
    // Not even written to the address yet.
    navigate('#s=8888888888&g=arts');
    go(-2);
    expect(store.goal.value).toBeNull();
    expect(store.sliders.value).toEqual({ ...uniform(6), kunst: 9 });
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    go(1);
    expect(store.goal.value).toBe('kok');
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(loc.hash).toBe('#s=6666666669&g=kok');
  });

  it('after a reload Back over a link reads the grades from the address', async () => {
    const { store, entries, navigate, go } = await load('#s=8888888888&g=arts', { navigation: 'reload', state: 'path 2 3' });
    navigate('#s=5555555555&g=kok');
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(entries[1]!.state).toBe('path 3 4');
    go(-1);
    expect(store.sliders.value).toEqual(uniform(8));
  });

  // The picker still has the grades of before the press on Kok's path; then a link was pasted.
  const HISTORY = [
    { state: 'path 1 1', hash: '#s=6666666666&l=nl' },
    { state: 'path 1 2', hash: '#s=6676666666&g=kok&l=nl' },
    { state: 'path 2 3', hash: '#s=8888888888&g=arts&l=nl' },
  ] as const;

  it('after a reload a jump over a link does not overwrite newer grades further on', async () => {
    const { store, entries, go } = await load('', { navigation: 'reload', entries: HISTORY, at: 2 });
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    go(-2);
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    go(1);
    expect(store.goal.value).toBe('kok');
    expect(store.sliders.value).toEqual({ ...uniform(6), scheikunde: 7 });
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(entries.map((e) => e.hash)).toEqual(HISTORY.map((e) => e.hash));
    // Back once more: the newest grades of the run stay.
    go(-1);
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(entries[0]!.hash).toBe('#s=6676666666&l=nl');
    go(1);
    expect(store.sliders.value.scheikunde).toBe(7);
  });

  it('a newer entry brings its language too', async () => {
    const entries = [HISTORY[0], { state: 'path 1 2', hash: '#s=6676666666&g=kok&l=en' }, HISTORY[2]];
    const { store, entries: after, go } = await load('', { navigation: 'reload', entries, at: 2 });
    go(-2);
    expect(store.lang.value).toBe('nl');
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    go(1);
    expect(store.lang.value).toBe('en');
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(after[1]!.hash).toBe('#s=6676666666&g=kok&l=en');
  });

  it('after a reload one step back at a time keeps the grades, and a press makes them the newest', async () => {
    const { store, entries, go } = await load('', { navigation: 'reload', entries: HISTORY, at: 2 });
    go(-1);
    go(-1);
    expect(store.goal.value).toBeNull();
    expect(store.sliders.value.scheikunde).toBe(7);
    store.setSlider('scheikunde', 5);
    go(1);
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(entries[1]!.hash).toBe('#s=6656666666&g=kok&l=nl');
  });

  it('opened by a jump back from another page, Forward reads newer grades too', async () => {
    const { store, go } = await load('', { navigation: 'back_forward', entries: HISTORY.slice(0, 2), at: 0 });
    go(1);
    expect(store.sliders.value.scheikunde).toBe(7);
    // After a reload the entry on screen has the newest grades.
    const again = await load('', { navigation: 'reload', entries: HISTORY.slice(0, 2), at: 0 });
    again.go(1);
    expect(again.store.sliders.value).toEqual(uniform(6));
  });

  it('Back over a link brings back the language too, also a guessed one, which stays out of the address', async () => {
    const { store, loc, navigate, go } = await load('#s=5555555555', { languages: ['en-GB'] });
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    navigate('#s=8888888888&l=nl');
    expect(store.lang.value).toBe('nl');
    go(-1);
    expect(store.lang.value).toBe('en');
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(loc.hash).toBe('#s=5555555555');
  });

  it('the notice goes with the grades it is about', async () => {
    const { store, navigate, go } = await load('');
    // Each entry gets its mark before the next step.
    const shown = () => {
      vi.advanceTimersByTime(store.HASH_DELAY_MS);
      return [store.linkNotice.value, store.fromLink.value];
    };
    navigate('#s=8888888888&g=arts&l=nl');
    expect(shown()).toEqual([true, true]);
    go(-1);
    expect(shown()).toEqual([false, false]);
    // Forward to the untouched link: as it was, and it still travels to the other page.
    go(1);
    expect(shown()).toEqual([true, true]);
    expect(store.otherViewHash.value).not.toContain('v=1');
    // After a press the notice stays, but the grades count as the child's own.
    store.setSlider('kunst', 9);
    go(-1);
    go(1);
    expect(shown()).toEqual([true, false]);
    expect(store.otherViewHash.value).toContain('v=1');
    // Another link in its place, without grades: nothing came from a link.
    go(-1);
    navigate('#g=arts&l=nl');
    expect(shown()).toEqual([false, false]);
    // Closed is closed.
    navigate('#s=4444444444');
    store.dismissFromLink();
    expect(shown()).toEqual([false, false]);
    go(-1);
    go(1);
    expect(shown()).toEqual([false, false]);
  });

  it('on the page with all professions Back from a pasted link brings back the own grades, without the notice', async () => {
    const { store, loc, navigate, go } = await load('#s=5555555555&l=nl&v=1', { view: 'cards' });
    store.setSlider('kunst', 6);
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    navigate('#s=8888888888&l=nl');
    expect(store.linkNotice.value).toBe(true);
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    go(-1);
    expect(store.sliders.value).toEqual({ ...uniform(5), kunst: 6 });
    expect([store.linkNotice.value, store.fromLink.value]).toEqual([false, false]);
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(loc.hash).toBe('#s=5555555556&l=nl');
    go(1);
    expect(store.linkNotice.value).toBe(true);
  });

  it('a link without grades over grades from a link takes the notice away', async () => {
    const { store, navigate } = await load('#s=8888888888&g=arts');
    expect(store.linkNotice.value).toBe(true);
    navigate('#g=kok');
    expect(store.sliders.value).toEqual(uniform(6));
    expect(store.linkNotice.value).toBe(false);
    expect(store.fromLink.value).toBe(false);
  });

  it('works without a history step when the browser refuses one (Safari rate limit)', async () => {
    const { store } = await load('', { replaceThrows: true });
    expect(() => store.showGoal('kok')).not.toThrow();
    expect(store.goal.value).toBe('kok');
  });
});

describe('hashchange', () => {
  it('applies the new state', async () => {
    const { store, navigate } = await load('');
    navigate('#s=a666666661&g=arts&l=nl');
    vi.advanceTimersByTime(1000);
    expect(store.sliders.value).toEqual({ ...uniform(6), wiskunde: 10, kunst: 1 });
    expect(store.goal.value).toBe('arts');
    expect(store.lang.value).toBe('nl');
  });

  it('keeps the current language when the new hash has none', async () => {
    const { store, navigate, loc } = await load('');
    store.setLang('ua');
    navigate('#s=7777777777');
    expect(store.lang.value).toBe('ua');
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(loc.hash).toBe('#s=7777777777&l=ua');
  });
});

describe('"grades from a link" notice', () => {
  it('shows when the page opens with grades in the hash', async () => {
    expect((await load('#s=8888888888')).store.fromLink.value).toBe(true);
    expect((await load('#s=8888888888&g=arts&l=nl')).store.fromLink.value).toBe(true);
  });

  it('does not show on a reload, a restored tab or a back/forward step', async () => {
    // The page wrote s= into its own address: these are the user's own grades.
    expect((await load('#s=8888888888', { navigation: 'reload' })).store.fromLink.value).toBe(false);
    expect((await load('#s=8888888888', { navigation: 'back_forward' })).store.fromLink.value).toBe(false);
  });

  it('does not show when the browser gives no navigation type', async () => {
    expect((await load('#s=8888888888', { navigation: null })).store.fromLink.value).toBe(false);
  });

  it('does not show without valid grades in the hash', async () => {
    expect((await load('')).store.fromLink.value).toBe(false);
    expect((await load('#l=nl&g=arts')).store.fromLink.value).toBe(false);
    expect((await load('#s=88888')).store.fromLink.value).toBe(false);
  });

  it('disappears after the first change of a grade', async () => {
    const { store } = await load('#s=8888888888');
    store.setSlider('wiskunde', 7);
    expect(store.fromLink.value).toBe(false);
  });

  it('can be dismissed', async () => {
    const { store } = await load('#s=8888888888');
    store.dismissFromLink();
    expect(store.fromLink.value).toBe(false);
  });

  it('shows again when a new link brings other grades', async () => {
    const { store, navigate } = await load('');
    navigate('#s=6666666666&g=arts');
    expect(store.fromLink.value).toBe(false);
    navigate('#s=9999999999');
    expect(store.fromLink.value).toBe(true);
  });
});

describe('switching views (the view-switch marker v=1)', () => {
  it('a page opened with the marker shows the grades as the user\'s own', async () => {
    expect((await load('#s=8888888888&v=1')).store.fromLink.value).toBe(false);
    expect((await load('#s=8888888888&g=arts&l=nl&v=1', { view: 'cards' })).store.fromLink.value).toBe(false);
  });

  it('only the exact marker counts', async () => {
    expect((await load('#s=8888888888&v=0')).store.fromLink.value).toBe(true);
    expect((await load('#s=8888888888&v=11')).store.fromLink.value).toBe(true);
    expect((await load('#s=8888888888&V=1')).store.fromLink.value).toBe(true);
  });

  it('carries no state and leaves the address on the first write', async () => {
    const { store, loc, replaceState } = await load('#s=8888888888&g=arts&l=nl&v=1');
    expect(store.sliders.value).toEqual(uniform(8));
    expect(store.goal.value).toBe('arts');
    expect(store.lang.value).toBe('nl');
    expect(loc.hash).toBe('#s=8888888888&g=arts&l=nl&v=1');
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(loc.hash).toBe('#s=8888888888&g=arts&l=nl');
  });

  it('leaves the address also when the rest of the hash is not valid', async () => {
    const { store, loc } = await load('#s=88888&v=1');
    expect(store.fromLink.value).toBe(false);
    expect(store.sliders.value).toEqual(uniform(6));
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(loc.hash).toBe('#s=6666666666');
  });

  it('the link to the other view adds it while the grades are the user\'s own', async () => {
    const own = await load('');
    expect(own.store.otherViewHash.value).toBe('#s=6666666666&v=1');
    own.store.setSlider('wiskunde', 7);
    own.store.setLang('ua');
    expect(own.store.otherViewHash.value).toBe('#s=7666666666&l=ua&v=1');

    const opened = await load('#s=8888888888&v=1');
    expect(opened.store.otherViewHash.value).toBe('#s=8888888888&v=1');
  });

  it('the link to the other view leaves it out while the notice shows, so the notice carries over', async () => {
    const { store } = await load('#s=8888888888&g=arts');
    expect(store.fromLink.value).toBe(true);
    expect(store.otherViewHash.value).toBe('#s=8888888888&g=arts');
    store.setSlider('wiskunde', 7);
    expect(store.otherViewHash.value).toBe('#s=7888888888&g=arts&v=1');
  });

  it('the link to the other view adds it after the notice is dismissed', async () => {
    const { store } = await load('#s=8888888888');
    store.dismissFromLink();
    expect(store.otherViewHash.value).toBe('#s=8888888888&v=1');
  });

  it('a card links to the path of its profession, with the grades, the language and the marker as they are now', async () => {
    const { store } = await load('#s=8888888888&g=arts&l=nl', { view: 'cards' });
    // Grades from a link: no marker, so the notice carries over.
    expect(store.pathFragment('kok')).toBe('s=8888888888&g=kok&l=nl');
    store.setSlider('wiskunde', 7);
    expect(store.pathFragment('kok')).toBe('s=7888888888&g=kok&l=nl&v=1');
    // The profession of this page itself stays.
    expect(store.goal.value).toBe('arts');
  });

  it('is read only when the page loads: a later hash change with other grades still shows the notice', async () => {
    const { store, navigate, loc } = await load('');
    navigate('#s=9999999999&v=1');
    expect(store.fromLink.value).toBe(true);
    vi.advanceTimersByTime(store.HASH_DELAY_MS);
    expect(loc.hash).toBe('#s=9999999999');
  });
});

describe('document title', () => {
  it('the path page says what it is for in each language', async () => {
    for (const [l, title] of [
      ['nl', 'Wat word ik? · Kies een beroep en zie de weg ernaartoe'],
      ['en', 'Wat word ik? · Choose a job and see the way there'],
      ['ua', 'Wat word ik? · Обери професію й побач шлях до неї'],
    ] as const) {
      expect((await load(`#s=6666666666&l=${l}`)).doc.title).toBe(title);
    }
  });

  it('the page with all professions has its own title in each language', async () => {
    for (const [l, title] of [
      ['nl', 'Wat word ik? - Alle beroepen'],
      ['en', 'Wat word ik? - All jobs'],
      ['ua', 'Wat word ik? - Усі професії'],
    ] as const) {
      expect((await load(`#s=6666666666&l=${l}`, { view: 'cards' })).doc.title).toBe(title);
    }
  });

  it('follows the language switch', async () => {
    const { store, doc } = await load('#l=nl', { view: 'cards' });
    store.setLang('en');
    expect(doc.title).toBe('Wat word ik? - All jobs');
  });
});
