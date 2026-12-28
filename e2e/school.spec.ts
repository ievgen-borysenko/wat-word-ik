import type { Page } from '@playwright/test';
import { PROFESSIONS } from '../src/data/professions';
import { examRouteOf } from '../src/engine/exam';
import { profilesOf, routeOf } from '../src/engine/route';
import { EXAM_SUBJECTS, SCHOOL_LEVELS, type ExamSubject, type SchoolLevel, type SchoolProfile } from '../src/engine/types';
import { TOTAL_JOBS, a11yIssues, expect, expectArialFont, expectWideFont, openSchool, settle, test, useArialFont, useWideFont } from './fixtures';
import { LANGS, NEVER, PHONES, readNow, said, sizes, stepsIn } from './pages';

// What holds on both school pages, onderbouw.html and bovenbouw.html, for every profession
// and every choice: each press shows, what fits is what the engine says, the sizes, the
// words and the accessibility. Runs in Chromium, and in WebKit where it is installed.

const SCHOOL_PAGES = ['onderbouw', 'bovenbouw'] as const;
type SchoolPage = (typeof SCHOOL_PAGES)[number];

/** Every level with every profile it has, and with none. */
const CHOICES: readonly (readonly [SchoolLevel, SchoolProfile | null])[] = SCHOOL_LEVELS.flatMap((level) =>
  [null, ...profilesOf(level)].map((profile) => [level, profile] as const),
);

/** No subject, each one alone, some pairs and threes, and all five. */
const SUBJECT_SETS: readonly (readonly ExamSubject[])[] = [
  [],
  ...EXAM_SUBJECTS.map((s) => [s]),
  ['wiskunde-a', 'natuurkunde'],
  ['wiskunde-b', 'natuurkunde'],
  ['natuurkunde', 'biologie'],
  ['natuurkunde', 'scheikunde', 'biologie'],
  ['wiskunde-b', 'natuurkunde', 'scheikunde'],
  EXAM_SUBJECTS,
];

const fits = (name: SchoolPage, id: string, level: SchoolLevel, profile: SchoolProfile | null, extras: readonly ExamSubject[]) => {
  const p = PROFESSIONS.find((x) => x.id === id)!;
  return (name === 'bovenbouw' ? examRouteOf(p, level, profile, new Set(extras)) : routeOf(p, level, profile)).state === 'open';
};

/**
 * Another state in the open page, as a link pasted into the address, without a load. The
 * page writes its own address a moment after each change; when that falls between the new
 * address and its event, which takes a test's speed, the address is set again.
 */
async function goNow(hash: string): Promise<void> {
  for (let i = 0; i < 9 && location.hash !== hash; i++) {
    const changed = new Promise((done) => window.addEventListener('hashchange', done, { once: true }));
    location.replace(hash);
    await changed;
    await new Promise((done) => setTimeout(done));
  }
  if (location.hash !== hash) throw new Error(`the address stays ${location.hash}, not ${hash}`);
}

/** goNow() in the page. */
const go = (page: Page, hash: string) => page.evaluate(goNow, hash);

interface State {
  readonly level: SchoolLevel;
  readonly profile: SchoolProfile | null;
  readonly extras: readonly ExamSubject[];
}

const state = (level: SchoolLevel, profile: SchoolProfile | null, extras: readonly ExamSubject[] = []): State => ({ level, profile, extras });
const STATES_OF_CHOICE = CHOICES.map(([level, profile]) => state(level, profile));

/**
 * In the page: the next task, by when it has rendered. Not a setTimeout, which browsers
 * slow down: this runs many thousand times.
 */
const rendered = () =>
  new Promise<void>((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      done();
    };
    port2.postMessage(null);
  });

/**
 * In the page: makes the choices with its own buttons and boxes. Not by the address, which
 * WebKit lets a script change only so often. The boxes that do not show are left as they are.
 */
async function chooseNow({ level, profile, extras }: State): Promise<void> {
  const { rendered } = window as unknown as { rendered: () => Promise<void> };
  for (const key of [level, profile ?? 'none']) {
    const button = document.querySelector<HTMLElement>(`main [role="radio"][data-key="${key}"]`);
    if (button?.getAttribute('aria-checked') === 'true') continue;
    button?.click();
    await rendered();
  }
  for (const box of document.querySelectorAll<HTMLInputElement>('main .extra-box')) {
    if (box.checked !== (extras as readonly string[]).includes(box.dataset['key'] ?? '')) box.click();
  }
  await rendered();
}

interface Press {
  readonly state: State;
  readonly control: string;
  /** Another control lies over its middle. */
  readonly covered: boolean;
  readonly moved: number;
  readonly before: ReturnType<typeof readNow>;
  readonly after: ReturnType<typeof readNow>;
  /** The level and the profile after the press, read from the buttons. */
  readonly level: string;
  readonly profile: string;
  readonly fits: boolean;
}

/** Puts the functions for the page into it; its CSP has no say over what a test evaluates. */
const install = (page: Page) =>
  page.evaluate(`window.readNow = ${readNow.toString()}; window.rendered = ${rendered.toString()}; window.chooseNow = ${chooseNow.toString()}`);

/** chooseNow() in the page. */
async function choose(page: Page, to: State): Promise<void> {
  await install(page);
  await page.evaluate(chooseNow, to);
}

/**
 * From each state, presses every button that is not chosen yet and every box, each from
 * that state again. A press scrolls no further than it must to reach the control, and goes
 * to whatever lies under the middle of it. Done inside the page: there are thousands.
 */
async function pressAll(page: Page, states: readonly State[], status: string): Promise<Press[]> {
  await install(page);
  return page.evaluate(
    async ([from, line]) => {
      const { readNow: read, chooseNow: choose, rendered } = window as unknown as { readNow: (sel: string) => Press['before']; chooseNow: (s: State) => Promise<void>; rendered: () => Promise<void> };
      const controls = () => [...document.querySelectorAll<HTMLElement>('main [role="radio"][aria-checked="false"], main .extra-box')];
      const chosen = () => [...document.querySelectorAll<HTMLElement>('main [aria-checked="true"]')].map((el) => el.dataset['key'] ?? '');
      const out: Press[] = [];
      for (const at of from) {
        await choose(at);
        const n = controls().length;
        for (let i = 0; i < n; i++) {
          if (i > 0) await choose(at);
          const el = controls()[i]!;
          el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
          const before = read(line);
          const b = el.getBoundingClientRect();
          const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
          const target = hit?.closest<HTMLElement>('button, input, label') ?? null;
          const covered = target !== el && !(target instanceof HTMLLabelElement && target.control === el);
          target?.click();
          await rendered();
          const key = el.dataset['key'] ?? '';
          const again = document.querySelector(`main [data-key="${key}"]`);
          const [level = '', profile = ''] = chosen();
          const after = read(line);
          const moved = again ? again.getBoundingClientRect().top - b.top : 0;
          const fits = document.querySelector('.path-left')?.classList.contains('is-done') ?? false;
          // A box may not show in the next state: it is turned back here.
          if (el instanceof HTMLInputElement && again instanceof HTMLInputElement) again.click();
          out.push({
            state: at,
            control: key,
            covered,
            moved,
            before,
            after,
            level,
            profile,
            fits,
          });
        }
      }
      return out;
    },
    [states, status] as const,
  );
}

const nameOf = ({ state: s, control }: Press) => `${s.level} ${s.profile ?? '-'} [${s.extras.join('+')}] press ${control}`;

/** What is wrong with a press: nothing readable changed, or the line that says what it did is not there, not new or out of view. */
function problems(presses: readonly Press[], size: string): string[] {
  const out: string[] = [];
  for (const p of presses) {
    const at = `${size} ${nameOf(p)}`;
    if (p.covered) out.push(`${at}: another element lies over it`);
    if (p.after.all === p.before.all) out.push(`${at}: nothing readable changed`);
    if (p.after.status === p.before.status) out.push(`${at}: the line stays "${p.after.status}"`);
    if (!p.after.statusReadable) out.push(`${at}: the line is out of view`);
    if (Math.abs(p.moved) > 1) out.push(`${at}: the button moved ${p.moved}px`);
  }
  return out.slice(0, 20);
}

const SIZES = (project: string) => (project === 'desktop' ? [{ width: 1280, height: 800 }] : PHONES);
const PARTS = 4;

for (const name of SCHOOL_PAGES) {
  test.describe(name, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
    });

    // Every profession with a study, every level and profile, every button and box from there.
    for (let part = 0; part < PARTS; part++) {
      test(`every press on every way shows in view and moves no button; what fits is the engine's (${part + 1}/${PARTS})`, async ({ page }, testInfo) => {
        test.setTimeout(300_000);
        const mine = PROFESSIONS.filter((p, i) => p.level > 0 && i % PARTS === part);
        for (const size of SIZES(testInfo.project.name)) {
          await page.setViewportSize(size);
          await openSchool(page, name, '#l=nl');
          for (const p of mine) {
            await page.locator(`.job[data-id="${p.id}"]`).click();
            const presses = await pressAll(page, STATES_OF_CHOICE, '.path-left');
            if (name === 'bovenbouw') {
              // Also with subjects, to take one away again: all five, chosen where the page has their boxes.
              await page.locator('.nav-views .nav-item').nth(1).click();
              await choose(page, state('havo', 'cm', EXAM_SUBJECTS));
              await page.goBack();
              await expect(page.locator('main.path')).toBeVisible();
              presses.push(...(await pressAll(page, [state('havo', 'cm', EXAM_SUBJECTS)], '.path-left')));
              await page.locator('.nav-views .nav-item').nth(1).click();
              await choose(page, state('havo', null));
              await page.goBack();
              await expect(page.locator('main.path')).toBeVisible();
            }
            // Three other levels and four other profiles from every state.
            expect(presses.length, p.id).toBeGreaterThanOrEqual(CHOICES.length * 7);
            expect(problems(presses, `${size.width}x${size.height} ${p.id}`)).toEqual([]);
            for (const s of presses) {
              const profile = s.profile === 'none' ? null : (s.profile as SchoolProfile);
              // The subjects of the state, with the pressed box turned over.
              const subjects = EXAM_SUBJECTS.filter((x) => s.state.extras.includes(x) !== (x === s.control));
              expect(s.fits, `${p.id} ${nameOf(s)}`).toBe(fits(name, p.id, s.level as SchoolLevel, profile, subjects));
            }
            await page.locator('.back').click();
          }
        }
      });
    }

    for (const [font, use, check] of [['Arial', useArialFont, expectArialFont], ['a wide font', useWideFont, expectWideFont]] as const) {
      test(`every press in "Mijn school" shows in view and moves no button, from every level and profile, on any screen (${font})`, async ({ page }, testInfo) => {
        test.setTimeout(300_000);
        await use(page);
        // Every level and profile in Dutch; in the other languages some, for the lengths of their texts.
        const some = [state('bbkb', null), state('gltl', 'zorg'), state('havo', null), state('havo', 'cm'), state('vwo', 'nt'), state('vwo', 'cm')];
        const subjects = name === 'bovenbouw' ? [state('havo', 'cm', EXAM_SUBJECTS)] : [];
        const screens =
          testInfo.project.name === 'desktop' ? [{ width: 1280, height: 800 }, { width: 900, height: 600 }] : [...PHONES, { width: 375, height: 812 }, { width: 320, height: 568 }, { width: 568, height: 320 }];
        for (const size of screens) {
          await page.setViewportSize(size);
          for (const lang of LANGS) {
            await openSchool(page, name, `#a=1&l=${lang}`);
            await check(page);
            const toggle = page.locator('.grades-toggle');
            if (await toggle.isVisible()) await toggle.click();
            const states = [...(lang === 'nl' ? STATES_OF_CHOICE : some), ...subjects];
            const presses = await pressAll(page, states, '.grades-change');
            expect(presses.length).toBeGreaterThanOrEqual(states.length * 7);
            expect(problems(presses, `${size.width}x${size.height} ${lang}`)).toEqual([]);
          }
        }
      });
    }

    test('the cards of all professions say what the engine says, for every level, profile and a spread of subjects', async ({ page }) => {
      test.setTimeout(120_000);
      await openSchool(page, name, '#a=1&l=nl');
      const sets = name === 'bovenbouw' ? SUBJECT_SETS : [[]];
      for (const [level, profile] of CHOICES) {
        for (const extras of level === 'havo' || level === 'vwo' ? sets : [[]]) {
          await choose(page, state(level, profile, extras));
          const at = `${level} ${profile ?? '-'} [${extras.join('+')}]`;
          const cards = await page.locator('.profs > li').evaluateAll((els) =>
            els.map((el) => ({
              id: (el as HTMLElement).dataset['id'] ?? '',
              fits: el.querySelector('.is-now') !== null,
              group: el.closest('section')?.getAttribute('aria-labelledby'),
              left: el.querySelector('.prof-left')?.textContent ?? '',
              missing: el.querySelector('.prof-needs')?.textContent ?? '',
            })),
          );
          expect(cards).toHaveLength(TOTAL_JOBS);
          for (const c of cards) {
            const open = fits(name, c.id, level, profile, extras);
            expect(c.fits, `${at} ${c.id}`).toBe(open);
            expect(c.group, `${at} ${c.id}`).toBe(open ? 'group-now' : 'group-way');
            if (open) expect(c.left, `${at} ${c.id}`).toBe('✓ past');
            else expect(stepsIn(c.left), `${at} ${c.id}`).toBeGreaterThan(0);
            expect(c.missing, `${at} ${c.id}`).not.toBe('');
          }
          const now = cards.filter((c) => c.fits).length;
          await expect(page.locator('.grades-count'), at).toHaveText(`${now} beroepen passen nu`);
          // The shortest way first.
          const steps = cards.filter((c) => !c.fits).map((c) => stepsIn(c.left));
          expect(steps, at).toEqual([...steps].sort((a, b) => a - b));
        }
      }
    });

    /** The states that differ in words or layout: every profession on its way, more choices for some, and the other two screens. */
    const STATES: readonly string[] = [
      '#n=havo',
      '#n=vwo&p=em&x=wa.wb.na.sk.bi',
      '#n=gltl&p=groen',
      ...PROFESSIONS.map((p) => `#n=havo&p=cm&g=${p.id}`),
      ...['arts', 'mechatronica-engineer', 'verpleegkundige', 'elektrotechnisch-ingenieur'].flatMap((g) => [
        `#n=bbkb&g=${g}`,
        `#n=gltl&p=groen&g=${g}`,
        `#n=havo&g=${g}`,
        `#n=vwo&p=ng&x=na&g=${g}`,
        `#n=vwo&p=nt&x=wa.wb.na.sk.bi&g=${g}`,
      ]),
      '#n=havo&a=1',
      '#n=bbkb&p=zorg&a=1',
      '#n=vwo&p=cm&x=wa&g=arts&a=1',
    ];
    /** A few of them, for the slow checks. */
    const FEW = ['#n=havo', '#n=gltl&p=groen&g=arts', '#n=havo&p=cm&g=mechatronica-engineer', '#n=vwo&p=ng&x=na&g=arts', '#n=havo&g=arts', '#n=havo&g=kassamedewerker', '#n=bbkb&p=zorg&a=1', '#n=vwo&p=cm&x=wa&g=arts&a=1'];

    /** Shows what is folded in: the exact rule, and "Mijn school" on a phone. */
    async function unfold(page: Page): Promise<void> {
      await page.evaluate(async () => {
        for (const d of document.querySelectorAll('details')) d.open = true;
        const toggle = document.querySelector<HTMLElement>('.grades-toggle[aria-expanded="false"]');
        if (toggle?.getClientRects().length) toggle.click();
        await new Promise((done) => setTimeout(done));
      });
    }

    for (const lang of LANGS) {
      test(`no lock, no door, no closed state and no verdict (${lang})`, async ({ page }) => {
        test.setTimeout(120_000);
        await openSchool(page, name, `#l=${lang}`);
        for (const state of STATES) {
          await go(page, `${state}&l=${lang}`);
          await unfold(page);
          expect(await said(page), state).not.toMatch(NEVER[lang]);
        }
        // What a press says, for something that fits and something that no longer does.
        for (const key of ['vwo', 'bbkb', 'havo']) {
          await page.locator(`main [data-key="${key}"]`).click();
          expect(await said(page), key).not.toMatch(NEVER[lang]);
        }
        await page.locator('.help-btn').click();
        const dialog = page.locator('.about-dialog');
        await expect(dialog).toBeVisible();
        expect(await dialog.innerText(), '"How it works"').not.toMatch(NEVER[lang]);
      });

      test(`no accessibility issues (${lang})`, async ({ page }) => {
        test.setTimeout(120_000);
        await openSchool(page, name, `#l=${lang}`);
        for (const state of FEW) {
          await go(page, `${state}&l=${lang}`);
          expect(await a11yIssues(page), state).toEqual([]);
          await unfold(page);
          expect(await a11yIssues(page), `${state}, unfolded`).toEqual([]);
        }
        await page.locator('main [data-key="havo"]').click();
        expect(await a11yIssues(page), 'after a press').toEqual([]);
        await page.locator('.help-btn').click();
        await expect(page.locator('.about-dialog')).toBeVisible();
        expect(await a11yIssues(page), '"How it works"').toEqual([]);
      });
    }

    async function checkSizes(page: Page, screens: readonly { width: number; height: number }[], font: string): Promise<void> {
      for (const size of screens) {
        await page.setViewportSize(size);
        for (const lang of LANGS) {
          await openSchool(page, name, `#l=${lang}`);
          for (const state of STATES) {
            await go(page, `${state}&l=${lang}`);
            await unfold(page);
            expect(await sizes(page), `${size.width}x${size.height}, ${lang}, ${state}, ${font}`).toEqual({ sideways: 0, small: [], out: [], targets: [] });
          }
          await page.locator('.help-btn').click();
          await settle(page);
          expect(await sizes(page), `${size.width}x${size.height}, ${lang}, "How it works", ${font}`).toMatchObject({ sideways: 0, small: [], targets: [] });
          await page.keyboard.press('Escape');
        }
      }
    }

    test('phones: nothing scrolls sideways, no text under 14px, no target under 44px', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name === 'desktop', 'phone sizes');
      test.setTimeout(180_000);
      await checkSizes(page, PHONES, 'system font');
    });

    test('phones with a wide system font: the same sizes hold', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name === 'desktop', 'phone sizes');
      test.setTimeout(180_000);
      await useWideFont(page);
      await openSchool(page, name);
      await expectWideFont(page);
      await checkSizes(page, PHONES, 'wide font');
    });

    test('desktop and tablet: nothing scrolls sideways, and the sizes hold', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'wide screens');
      test.setTimeout(180_000);
      const screens = [{ width: 768, height: 1024 }, { width: 900, height: 700 }, { width: 1280, height: 800 }];
      await checkSizes(page, screens, 'system font');
      await useWideFont(page);
      await checkSizes(page, screens, 'wide font');
    });

    for (const [font, use, check] of [['Arial', useArialFont, expectArialFont], ['a wide font', useWideFont, expectWideFont]] as const) {
      test(`phones: words on the buttons and boxes stay whole (${font})`, async ({ page }, testInfo) => {
        test.skip(testInfo.project.name === 'desktop', 'phone sizes');
        await use(page);
        for (const size of PHONES) {
          await page.setViewportSize(size);
          for (const lang of LANGS) {
            await openSchool(page, name, `#n=havo&a=1&l=${lang}`);
            await check(page);
            for (const state of ['#n=havo&a=1', '#n=gltl&a=1', '#n=havo&g=arts', '#n=gltl&g=arts', '#n=havo&g=mechatronica-engineer']) {
              await go(page, `${state}&l=${lang}`);
              await unfold(page);
              const broken = await page.locator('.choice-label, .choice-note').evaluateAll((els) =>
                els.flatMap((el) => {
                  const text = el.firstChild as Text;
                  return [...text.data.matchAll(/[\p{L}\p{M}'’]+/gu)].flatMap((m) => {
                    const range = document.createRange();
                    range.setStart(text, m.index);
                    range.setEnd(text, m.index + m[0].length);
                    return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1 ? [m[0]] : [];
                  });
                }),
              );
              expect(broken, `${size.width}, ${lang}, ${state}`).toEqual([]);
            }
          }
        }
      });
    }
  });
}
