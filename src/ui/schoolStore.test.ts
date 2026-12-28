import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SchoolPage } from './schoolStore';

/*
 * The store of the two school pages, against small stand-ins for location, history,
 * document and window, as in store.test.ts. It loads store.ts too, for the language and the
 * chosen profession, but starts only its own sync.
 */

async function load(page: SchoolPage, hash = '', languages: readonly string[] = ['de-DE'], state: string | null = null) {
  vi.resetModules();
  // The session history: the entries with their state and hash, and the one on screen.
  const entries: { state: unknown; hash: string }[] = [{ state, hash }];
  let at = 0;
  const loc = { hash };
  const show = () => {
    history.state = entries[at]!.state;
    loc.hash = entries[at]!.hash;
  };
  const replaceState = vi.fn((next: unknown, _title: string, url: string) => {
    entries[at] = { state: next, hash: url };
    show();
  });
  const pushState = vi.fn((next: unknown, _title: string, url: string) => {
    entries.splice(++at, Infinity, { state: next, hash: url });
    show();
  });
  const history = { state: state as unknown, replaceState, pushState };
  const win = new EventTarget();
  vi.stubGlobal('location', loc);
  vi.stubGlobal('history', history);
  const doc = { documentElement: { lang: '' }, title: '' };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', win);
  vi.stubGlobal('navigator', { languages });
  const school = await import('./schoolStore');
  const store = await import('./store');
  const { HASH_DELAY_MS } = await import('./pageHistory');
  school.startSchoolSync(page);
  /** A link pasted into the address of the open page. */
  const navigate = (next: string) => {
    entries.splice(++at, Infinity, { state: null, hash: next });
    show();
    win.dispatchEvent(new Event('hashchange'));
  };
  const go = (by: number) => {
    at += by;
    show();
    win.dispatchEvent(new Event('hashchange'));
  };
  const settle = () => vi.advanceTimersByTime(HASH_DELAY_MS);
  return { school, store, loc, doc, entries, replaceState, pushState, navigate, go, settle };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

for (const page of ['onderbouw', 'bovenbouw'] as const) {
  describe(`${page}: level, profile and address`, () => {
    it('opens on havo without a profile, and writes that once', async () => {
      const { school, loc, replaceState, settle } = await load(page);
      expect(school.level.value).toBe('havo');
      expect(school.profile.value).toBeNull();
      expect(school.extras.value).toEqual([]);
      expect(school.all.value).toBe(false);
      settle();
      expect(replaceState).toHaveBeenCalledTimes(1);
      expect(loc.hash).toBe('#n=havo');
    });

    it('reads its state from the link and drops what it does not own', async () => {
      const { school, store, loc, settle } = await load(page, '#s=a666666661&g=arts&n=vwo&p=ng&x=na.zz.wb&a=1&l=ua&v=1');
      expect(school.level.value).toBe('vwo');
      expect(school.profile.value).toBe('ng');
      expect(school.all.value).toBe(true);
      expect(store.goal.value).toBe('arts');
      expect(store.lang.value).toBe('ua');
      settle();
      // The subjects are the bovenbouw page's own.
      expect(loc.hash).toBe(page === 'bovenbouw' ? '#n=vwo&p=ng&x=wb.na&g=arts&a=1&l=ua' : '#n=vwo&p=ng&g=arts&a=1&l=ua');
    });

    it('a new level keeps the profile only when it belongs to that level', async () => {
      const { school, loc, settle } = await load(page, '#n=havo&p=nt');
      school.setLevel('vwo');
      expect(school.profile.value).toBe('nt');
      school.setLevel('gltl');
      expect(school.profile.value).toBeNull();
      school.setProfile('zorg');
      school.setLevel('bbkb');
      expect(school.profile.value).toBe('zorg');
      school.setProfile('nt');
      expect(school.profile.value).toBeNull();
      settle();
      expect(loc.hash).toBe('#n=bbkb');
    });

    it('remembers the last profile of each family in memory, so passing the other family loses nothing', async () => {
      const { school, loc, navigate, settle } = await load(page, '#n=vwo&p=nt');
      // Arrowing through the level row: vwo -> bb/kb -> gl/tl -> havo.
      school.setLevel('bbkb');
      expect(school.profile.value).toBeNull();
      school.setLevel('gltl');
      expect(school.profile.value).toBeNull();
      school.setLevel('havo');
      expect(school.profile.value).toBe('nt');
      // The vmbo direction is remembered as well, and "not chosen yet" is a choice too.
      school.setLevel('gltl');
      school.setProfile('zorg');
      school.setLevel('vwo');
      expect(school.profile.value).toBe('nt');
      school.setProfile(null);
      school.setLevel('bbkb');
      expect(school.profile.value).toBe('zorg');
      school.setLevel('havo');
      expect(school.profile.value).toBeNull();
      school.setProfile('em');
      settle();
      expect(loc.hash).toBe('#n=havo&p=em');
      expect(school.lastProfile.value).toEqual({ vmbo: 'zorg', havovwo: 'em' });
      // A link counts as a choice.
      navigate('#n=havo&p=cm');
      school.setLevel('gltl');
      school.setLevel('vwo');
      expect(school.profile.value).toBe('cm');
    });

    it('writes the language only once it was chosen', async () => {
      const { store, loc, settle } = await load(page, '#n=vwo', ['uk-UA']);
      expect(store.lang.value).toBe('ua');
      settle();
      expect(loc.hash).toBe('#n=vwo');
      store.setLang('nl');
      settle();
      expect(loc.hash).toBe('#n=vwo&l=nl');
    });

    it('its links carry the state of the other school page, and the profession and the language to groep 6-8', async () => {
      const { school, store } = await load(page, '#n=vwo&p=ng&x=na&g=arts');
      expect(school.schoolFragment.value).toBe('n=vwo&p=ng&g=arts');
      expect(store.linkFragment.value).toBe('g=arts');
      store.setLang('nl');
      school.showAll(true);
      expect(school.schoolFragment.value).toBe('n=vwo&p=ng&g=arts&a=1&l=nl');
      expect(store.linkFragment.value).toBe('g=arts&l=nl');
    });

    it('has its own title in each language, following the switch', async () => {
      const titles = {
        onderbouw: { nl: 'Onderbouw', en: 'Secondary years 1-3', ua: '1-3 клас середньої школи' },
        bovenbouw: { nl: 'Bovenbouw', en: 'Secondary, upper years', ua: 'Старші класи середньої школи' },
      }[page];
      for (const l of ['nl', 'en', 'ua'] as const) expect((await load(page, `#n=havo&l=${l}`)).doc.title).toBe(`Wat word ik? - ${titles[l]}`);
      const { store, doc } = await load(page, '#l=nl');
      store.setLang('en');
      expect(doc.title).toBe(`Wat word ik? - ${titles.en}`);
      expect(doc.documentElement.lang).toBe('en-GB');
    });
  });
}

describe('screens and Back', () => {
  it('a profession and the view with all of them are steps, with the choices as they are now', async () => {
    const { school, store, entries, go, settle } = await load('onderbouw', '#n=havo');
    school.showWay('arts');
    expect(entries.map((e) => e.hash)).toEqual(['#n=havo', '#n=havo&g=arts']);
    school.setLevel('vwo');
    school.setProfile('ng');
    school.showAll(true);
    expect(entries.map((e) => e.hash)).toEqual(['#n=havo', '#n=vwo&p=ng&g=arts', '#n=vwo&p=ng&g=arts&a=1']);
    school.showWay('kok');
    expect(school.all.value).toBe(false);
    expect(entries).toHaveLength(4);
    // The same screen again is no step.
    school.showWay('kok');
    school.showAll(false);
    expect(entries).toHaveLength(4);

    go(-1);
    expect([store.goal.value, school.all.value]).toEqual(['arts', true]);
    go(-2);
    // The picker, whose address still had havo: the choices stay as the child left them.
    expect([store.goal.value, school.all.value]).toEqual([null, false]);
    expect([school.level.value, school.profile.value]).toEqual(['vwo', 'ng']);
    settle();
    expect(entries[0]!.hash).toBe('#n=vwo&p=ng');
  });

  it('a pasted link brings its own choices, and Back the ones from before it', async () => {
    const { school, store, navigate, go, settle } = await load('bovenbouw', '#n=havo&p=em&x=na');
    school.showWay('arts');
    school.setExtra('biologie', true);
    navigate('#n=vwo&p=cm&x=wb.sk&g=kok&l=en');
    expect([school.level.value, school.profile.value, store.goal.value, store.lang.value]).toEqual(['vwo', 'cm', 'kok', 'en']);
    expect(school.extras.value).toEqual(['wiskunde-b', 'scheikunde']);
    settle();
    go(-1);
    expect([school.level.value, school.profile.value, store.goal.value]).toEqual(['havo', 'em', 'arts']);
    expect(school.extras.value).toEqual(['natuurkunde', 'biologie']);
    navigate('#n=bbkb&p=groen&x=na');
    expect(school.profile.value).toBe('groen');
    expect(school.extras.value).toEqual([]);
  });

  it('after a reload Back keeps the newest choices', async () => {
    const { school, store, entries, go } = await load('onderbouw', '#n=vwo&p=nt&g=arts', ['nl'], 'path 1 2');
    entries.unshift({ state: 'path 1 1', hash: '#n=havo' });
    go(0);
    expect([school.level.value, school.profile.value, store.goal.value]).toEqual(['vwo', 'nt', null]);
    school.setLevel('gltl');
    go(1);
    expect([school.level.value, store.goal.value]).toEqual(['gltl', 'arts']);
  });
});

describe('the exam subjects of the bovenbouw page', () => {
  it('a box adds or removes a subject; the hash keeps them in a fixed order', async () => {
    const { school, loc, settle } = await load('bovenbouw', '#n=havo&p=cm');
    school.setExtra('natuurkunde', true);
    school.setExtra('wiskunde-a', true);
    school.setExtra('natuurkunde', true);
    expect(school.extras.value).toEqual(['wiskunde-a', 'natuurkunde']);
    settle();
    expect(loc.hash).toBe('#n=havo&p=cm&x=wa.na');
    school.setExtra('wiskunde-a', false);
    settle();
    expect(loc.hash).toBe('#n=havo&p=cm&x=na');
  });

  it('the ways and the count follow the choices, with the subjects only on that page', async () => {
    const { school } = await load('bovenbouw', '#n=havo&p=cm');
    expect(school.ways.value.size).toBe(36);
    expect(school.fitting.value).toBe(23);
    expect(school.ways.value.get('mechatronica-engineer')?.left).toBe(2);
    school.setExtra('wiskunde-a', true);
    expect(school.ways.value.get('mechatronica-engineer')?.left).toBe(1);
    school.setExtra('natuurkunde', true);
    expect(school.ways.value.get('mechatronica-engineer')?.fits).toBe(true);
    expect(school.fitting.value).toBe(28);

    const early = (await load('onderbouw', '#n=havo&p=cm&x=wa.na')).school;
    expect(early.fitting.value).toBe(23);
    expect(early.ways.value.get('mechatronica-engineer')?.profile.kind).toBe('other');
  });

  it('a vmbo level keeps the subjects in memory but out of the hash, and brings them back after', async () => {
    const { school, loc, settle } = await load('bovenbouw', '#n=vwo&p=nt&x=bi');
    school.setLevel('gltl');
    settle();
    expect(loc.hash).toBe('#n=gltl');
    expect(school.extras.value).toEqual(['biologie']);
    school.setLevel('vwo');
    settle();
    expect(loc.hash).toBe('#n=vwo&p=nt&x=bi');
  });
});
