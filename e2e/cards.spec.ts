import type { Page } from '@playwright/test';
import { PROFESSIONS, PROFESSION_BY_ID } from '../src/data/professions';
import { decodeSliders } from '../src/engine/hash';
import { evaluate, openSet, uniformSliders, withSlider } from '../src/engine/scoring';
import { GRADE_MAX, GRADE_MIN, SUBJECT_IDS, type Sliders, type SubjectId } from '../src/engine/types';
import {
  TOTAL_JOBS,
  a11yIssues,
  expect,
  expectArialFont,
  expectWideFont,
  hash,
  navLink,
  openCards,
  openPath,
  test,
  useArialFont,
  useWideFont,
} from './fixtures';
import { LANGS, NEVER, PHONES, readable, said, sizes, stepsIn } from './primary';

// "Alle beroepen" (deuren.html): every profession as a card with the steps left, and
// "Mijn cijfers", the ten grades. Runs in Chromium, and in WebKit where it is installed
// (E2E_WEBKIT=1, see playwright.config.ts).

/** Maths 7, physics 6, chemistry 5, biology 7, Dutch 7, English 6, history 7, geography 6, technology 7, art 4. */
const MID = '7657767674';

const card = (page: Page, id: string) => page.locator(`.profs [data-id="${id}"] .prof`);
const toggle = (page: Page) => page.locator('.grades-toggle');
const row = (page: Page, subject: SubjectId) => page.locator(`.grades-list [data-subject="${subject}"]`);
const press = (page: Page, subject: SubjectId, by: 1 | -1) => row(page, subject).locator('.step-btn').nth(by === 1 ? 1 : 0).click();
const count = (page: Page) => page.locator('.grades-count');
const change = (page: Page) => page.locator('.grades-change');

/** Opens "Mijn cijfers"; on a wide screen it is always open and has no button. */
async function openGrades(page: Page): Promise<void> {
  if (await toggle(page).isVisible()) await toggle(page).click();
  await expect(page.locator('.grades-list')).toBeVisible();
}

/** The states of the page that differ in words or layout, as hash and what to do then. */
const STATES: readonly (readonly [name: string, hash: string, act?: (page: Page) => Promise<void>])[] = [
  ['closed', ''],
  ['closed, low grades, a profession, from a link', '#s=1111111111&g=elektrotechnisch-ingenieur'],
  ['closed, all possible', '#s=aaaaaaaaaa&v=1'],
  ['closed, one field', '', (page) => page.locator('.pick-field').nth(2).click()],
  ['open, before a press', '', openGrades],
  ['open, seven new', '#s=9925487855&v=1', async (page) => {
    await openGrades(page);
    await press(page, 'techniek', 1);
  }],
  ['open, many nearer', '#s=4444444444&v=1', async (page) => {
    await openGrades(page);
    await press(page, 'nederlands', 1);
  }],
  ['open, nothing changes, a grade of 10', '#s=9999999999&v=1', async (page) => {
    await openGrades(page);
    await press(page, 'wiskunde', 1);
  }],
  ['open and closed again', '#s=5555555555&v=1', async (page) => {
    await openGrades(page);
    await press(page, 'techniek', 1);
    if (await toggle(page).isVisible()) await toggle(page).click();
  }],
];

async function openState(page: Page, [, hashPart, act]: (typeof STATES)[number], lang: string): Promise<void> {
  await openCards(page, `${hashPart || '#'}${hashPart ? '&' : ''}l=${lang}`);
  await act?.(page);
}

/** What the cards say, by id: the steps in their Dutch text, the pips still to do, and the group they are in. */
const cardsOf = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.profs > li')].map((li) => ({
      id: li.getAttribute('data-id') ?? '',
      left: li.querySelector('.prof-left')?.textContent ?? '',
      needs: (li.querySelector('.prof-needs')?.textContent ?? '').replaceAll('\u00A0', ' '),
      todo: li.querySelectorAll('.pip.is-todo').length,
      group: li.closest('section')?.getAttribute('aria-labelledby') ?? '',
    })),
  );

async function expectCardsMatch(page: Page, sliders: Sliders, where: string): Promise<void> {
  const cards = await cardsOf(page);
  expect(cards.map((c) => c.id).sort(), where).toEqual(PROFESSIONS.map((p) => p.id).sort());
  for (const c of cards) {
    const p = PROFESSION_BY_ID.get(c.id)!;
    const e = evaluate(p, sliders);
    const at = `${c.id}, ${where}`;
    expect(stepsIn(c.left), at).toBe(e.stepsToOpen);
    if (e.open) expect(c.left, at).toBe('✓ kan nu al');
    expect(c.group, at).toBe(e.open ? 'group-now' : 'group-way');
    // One pip is one step, up to nine.
    expect(c.todo, at).toBe(Math.min(9, e.stepsToOpen));
    // Every subject it needs is on the card, with what is still missing.
    if (p.needs.length === 0) expect(c.needs, at).toBe('geen cijfers nodig');
    else {
      const parts = c.needs.split(', ');
      expect(parts, at).toHaveLength(p.needs.length);
      expect(parts.reduce((n, s) => n + Number(/ \+(\d+)$/.exec(s)?.[1] ?? 0), 0), at).toBe(e.stepsToOpen);
      expect(parts.filter((s) => s.startsWith('✓ ')), at).toHaveLength(p.needs.length - e.deficits.length);
    }
  }
  // Possible now first, then the shortest way first.
  const lefts = cards.map((c) => stepsIn(c.left));
  expect(lefts, where).toEqual([...lefts].sort((a, b) => a - b));
}

test('every card says the steps the engine computes, with its subjects, the nearest first', async ({ page }) => {
  for (const s of ['1111111111', '4444444444', '5555555555', '6666666666', '7777777777', 'aaaaaaaaaa', MID, '8876677665', '1a1a1a1a1a', '3958274616']) {
    await openCards(page, `#s=${s}&l=nl&v=1`);
    const sliders = decodeSliders(s)!;
    await expectCardsMatch(page, sliders, s);
    await expect(count(page)).toHaveText(`${openSet(PROFESSIONS, sliders).size} beroepen kunnen nu al`);
  }
});

test('the page: its title, its order by steps and then by name, and a filter by kind of work', async ({ page }) => {
  await openCards(page, '#l=nl');
  await expect(page).toHaveTitle('Wat word ik? - Alle beroepen');
  await expect(page.locator('main h2')).toHaveText('Alle beroepen');
  await expect(page.locator('.groups h3')).toHaveText([/^Kan nu al\s+17$/, /^Onderweg\s+19$/]);
  const names = await page.locator('[aria-labelledby="group-now"] .prof-name').allTextContents();
  expect(names).toEqual([...names].sort(new Intl.Collator('nl', { sensitivity: 'base' }).compare));

  await page.getByRole('button', { name: 'Zorg', exact: true }).click();
  const care = PROFESSIONS.filter((p) => p.field === 'care').map((p) => p.id).sort();
  expect((await cardsOf(page)).map((c) => c.id).sort()).toEqual(care);
  // The line in "Mijn cijfers" keeps counting all of them.
  await expect(count(page)).toHaveText('17 beroepen kunnen nu al');
  await page.getByRole('button', { name: 'Alles', exact: true }).click();
  await expect(page.locator('.prof')).toHaveCount(TOTAL_JOBS);

  // With everything possible there is one group.
  await openCards(page, '#s=aaaaaaaaaa&l=nl');
  await expect(page.locator('.groups h3')).toHaveText([/^Kan nu al\s+36$/]);
});

test('a + names every profession it opens; a − says what is on the way again', async ({ page }) => {
  await openCards(page, '#s=9925487855&l=nl&v=1');
  await openGrades(page);
  await expect(change(page)).toHaveText('Tik op − of +. Hier lees je wat er verandert.');
  const before = decodeSliders('9925487855')!;
  for (const [subject, by] of [['techniek', 1], ['techniek', -1], ['kunst', -1], ['wiskunde', 1], ['engels', 1]] as const) {
    await page.goto('about:blank');
    await openCards(page, '#s=9925487855&l=nl&v=1');
    await openGrades(page);
    const after = withSlider(before, subject, before[subject] + by);
    const [was, now] = [openSet(PROFESSIONS, before), openSet(PROFESSIONS, after)];
    const [gained, lost] = [[...now].filter((id) => !was.has(id)), [...was].filter((id) => !now.has(id))];
    await press(page, subject, by);
    await expect(count(page)).toHaveText(`${now.size} beroepen kunnen nu al`);
    const text = (await change(page).textContent()) ?? '';
    expect(text.includes('Nu erbij:'), `${subject} ${by}: ${text}`).toBe(gained.length > 0);
    expect(text.includes('Weer onderweg:'), `${subject} ${by}: ${text}`).toBe(lost.length > 0);
    for (const id of [...gained, ...lost]) expect(text).toContain(await card(page, id).locator('.prof-name').innerText());
    // The new ones carry a mark and stand first.
    await expect(page.locator('.prof-new')).toHaveCount(gained.length);
    const first = (await cardsOf(page)).slice(0, gained.length).map((c) => c.id);
    expect(first.sort()).toEqual(gained.sort());
  }
});

test('a line for every kind of change: nearer, further, nothing', async ({ page }) => {
  await openCards(page, '#s=4444444444&l=nl&v=1');
  await openGrades(page);
  await press(page, 'nederlands', 1);
  await expect(change(page)).toHaveText(/^📖 5 Dichterbij: [^,]+, .+ en nog \d+$/);
  await press(page, 'nederlands', -1);
  await expect(change(page)).toHaveText(/^📖 4 Iets verder: [^,]+, .+ en nog \d+$/);
  // Screen readers hear it once the presses rest.
  await expect(page.locator('main [aria-live]')).toHaveText(/^Nederlands: 4\. 5 beroepen kunnen nu al\. Iets verder: /);

  // Past every flag nothing changes, and the line says that.
  await openCards(page, '#s=9999999999&l=nl&v=1');
  await openGrades(page);
  await press(page, 'kunst', 1);
  await expect(change(page)).toHaveText(/^🎨 10 Alle beroepen blijven gelijk\.$/);

  // Grades from a link pasted into the address: the last press says nothing about them.
  await expect.poll(() => hash(page)).toBe('#s=999999999a&l=nl');
  await page.evaluate(() => (location.hash = '#s=6666666666&l=nl'));
  await expect(count(page)).toHaveText('17 beroepen kunnen nu al');
  await expect(change(page)).toHaveText('Tik op − of +. Hier lees je wat er verandert.');
  await expect(page.locator('.link-notice')).toHaveCount(1);
  // Back to the own grades: they did not come from a link.
  await page.waitForTimeout(400);
  await page.goBack();
  await expect(row(page, 'kunst').locator('.grade')).toHaveText('10');
  await expect(page.locator('.link-notice')).toHaveCount(0);
  await page.waitForTimeout(400);
  expect(await hash(page)).toBe('#s=999999999a&l=nl');
});

/** The line with what a press did lies whole inside the screen, and nothing covers its corners or its middle. */
const changeInView = (page: Page) =>
  change(page).evaluate((el) => {
    const b = el.getBoundingClientRect();
    if (b.top < 0 || b.left < 0 || b.bottom > innerHeight || b.right > innerWidth) return false;
    const points = [[b.left + 14, b.top + 4], [b.right - 14, b.top + 4], [b.left + 14, b.bottom - 4], [b.right - 14, b.bottom - 4], [b.left + b.width / 2, b.top + b.height / 2]];
    return points.every(([x = 0, y = 0]) => el.contains(document.elementFromPoint(x, y)));
  });

for (const grade of [4, 5, 6, 7]) {
  test(`all grades ${grade}: every press in "Mijn cijfers" shows in view, and the cards follow the engine`, async ({ page }, testInfo) => {
    test.setTimeout(180_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    let presses = 0;
    for (const size of testInfo.project.name === 'desktop' ? [{ width: 1280, height: 800 }] : PHONES) {
      await page.setViewportSize(size);
      await openCards(page, `#s=${String(grade).repeat(SUBJECT_IDS.length)}&l=nl&v=1`);
      await openGrades(page);
      let sliders = uniformSliders(grade);
      for (const subject of SUBJECT_IDS) {
        for (const by of [1, -1, -1, 1] as const) {
          const next = sliders[subject] + by;
          if (next < GRADE_MIN || next > GRADE_MAX) throw new Error(`grade ${next}`);
          const where = `${size.width}x${size.height}, ${subject} from ${sliders[subject]} to ${next}, the rest ${grade}`;
          const button = row(page, subject).locator('.step-btn').nth(by === 1 ? 1 : 0);
          await button.scrollIntoViewIfNeeded();
          const seen = await readable(page, '.grades-change');
          await button.click();
          await expect(row(page, subject).locator('.grade')).toHaveText(String(next));
          const now = await readable(page, '.grades-change');
          presses++;
          expect(now.all, `nothing readable changed: ${where}`).not.toBe(seen.all);
          // Not only the grade itself: the line that says what the press did.
          expect(now.rest, `only the grade changed: ${where}`).not.toBe(seen.rest);
          expect(now.status, where).not.toBe(seen.status);
          expect(await changeInView(page), `the line with the change is out of view: ${where}`).toBe(true);
          const before = openSet(PROFESSIONS, sliders);
          sliders = withSlider(sliders, subject, next);
          const after = openSet(PROFESSIONS, sliders);
          await expect(count(page), where).toHaveText(`${after.size} beroepen kunnen nu al`);
          await expect(count(page), where).toBeInViewport({ ratio: 1 });
          expect(now.status.includes('Nu erbij:'), where).toBe([...after].some((id) => !before.has(id)));
          await expectCardsMatch(page, sliders, where);
        }
      }
    }
    expect(presses).toBe(4 * SUBJECT_IDS.length * (testInfo.project.name === 'desktop' ? 1 : PHONES.length));
  });
}

/** For each subject the press that adds the most professions at once: all other grades 10. */
const LONGEST: readonly (readonly [s: string, subject: SubjectId])[] = SUBJECT_IDS.map((subject, i) => {
  const added = (g: number) => PROFESSIONS.filter((p) => p.needs.some((n) => n.subject === subject && n.min === g + 1)).length;
  const grades = Array.from({ length: GRADE_MAX - GRADE_MIN }, (_, k) => k + GRADE_MIN);
  const from = grades.reduce((best, g) => (added(g) > added(best) ? g : best));
  return [`${'a'.repeat(i)}${from}${'a'.repeat(SUBJECT_IDS.length - 1 - i)}`, subject];
});

for (const [font, use, check] of [['Arial', useArialFont, expectArialFont], ['a wide font', useWideFont, expectWideFont]] as const) {
  test(`no press moves the buttons, on any screen (${font})`, async ({ page }, testInfo) => {
    test.setTimeout(180_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await use(page);
    await openCards(page);
    await check(page);
    const wide = testInfo.project.name === 'desktop';
    const boxes = () =>
      page.locator('.grades-list .step-btn').evaluateAll((els) => els.map((e) => [e.getBoundingClientRect().left, e.getBoundingClientRect().top]));
    let longest = 0;
    for (const size of wide
      ? [{ width: 1280, height: 800 }, { width: 1280, height: 600 }, { width: 900, height: 700 }]
      : [...PHONES, { width: 360, height: 640 }, { width: 320, height: 568 }, { width: 568, height: 320 }]) {
      await page.setViewportSize(size);
      for (const lang of LANGS) {
        for (const [s, subject] of [...LONGEST, ['8876677665', 'techniek'], ['6666666666', 'techniek'], ['4444444444', 'nederlands']] as const) {
          await openCards(page, `#s=${s}&l=${lang}&v=1`);
          await openGrades(page);
          // The last subjects scroll into view on a low screen; from there on nothing moves.
          await row(page, subject).locator('.is-plus').scrollIntoViewIfNeeded();
          const before = await boxes();
          expect(before).toHaveLength(2 * SUBJECT_IDS.length);
          for (const by of [1, -1, -1, 1] as const) {
            await press(page, subject, by);
            expect(await boxes(), `${size.width}x${size.height}, ${lang}, ${s}, ${subject} ${by}`).toEqual(before);
            longest = Math.max(longest, await page.locator('.prof-new').count());
          }
        }
      }
    }
    // The longest text was among them.
    expect(longest).toBe(7);
  });
}

test('no press moves the buttons of a scrolled page on a wide screen, with all cards or a few', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'wide screens');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const tops = () => page.locator('.grades-list .step-btn').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
  for (const size of [{ width: 1280, height: 800 }, { width: 1280, height: 600 }, { width: 900, height: 700 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(size);
    for (const field of [0, 3]) {
      for (const y of [60, 500, 1e6]) {
        await openCards(page, '#s=6666666666&l=nl&v=1');
        await page.locator('.pick-field').nth(field).click();
        await page.evaluate((to) => window.scrollTo(0, to), y);
        const before = await tops();
        for (const by of [-1, 1, 1] as const) {
          // Without the scrolling a test's click may do.
          await row(page, 'techniek').locator('.step-btn').nth(by === 1 ? 1 : 0).dispatchEvent('click');
          await expect(change(page)).toHaveText(/^🔧/);
          const after = await tops();
          after.forEach((top, i) => expect(Math.abs(top - before[i]!), `${size.width}x${size.height}, field ${field}, from ${y}, ${by}`).toBeLessThan(1.5));
        }
      }
    }
  }
});

test('all ten grades fit a phone, and the sheet never hides the last card', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'desktop', 'phone sizes');
  await useArialFont(page);
  await openCards(page);
  await expectArialFont(page);
  for (const size of PHONES) {
    await page.setViewportSize(size);
    for (const lang of LANGS) {
      const where = `${size.width}x${size.height}, ${lang}`;
      await openCards(page, `#s=aaaaaaaa5a&l=${lang}&v=1`);
      await openGrades(page);
      await press(page, 'techniek', 1);
      await expect(page.locator('.prof-new')).toHaveCount(7);
      const bottoms = await page.locator('.grades-list .step-btn').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().bottom));
      expect(Math.max(...bottoms), where).toBeLessThanOrEqual(size.height);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const [last, sheet] = await page.evaluate(() => [
        document.querySelector('.path-footer')!.getBoundingClientRect().bottom,
        document.querySelector('.grades')!.getBoundingClientRect().top,
      ]);
      expect(last, where).toBeLessThanOrEqual(sheet!);
    }
  }
});

test('on a very low screen the grades scroll under the lines, which stay in view', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'desktop', 'phone sizes');
  for (const size of [{ width: 320, height: 480 }, { width: 700, height: 340 }]) {
    await page.setViewportSize(size);
    await openCards(page, '#s=5555555555&l=nl&v=1');
    await openGrades(page);
    const plus = row(page, 'techniek').locator('.is-plus');
    await plus.scrollIntoViewIfNeeded();
    await plus.click();
    await expect(change(page)).toContainText('Nu erbij:');
    expect(await changeInView(page), `${size.width}x${size.height}`).toBe(true);
    await expect(count(page)).toBeInViewport({ ratio: 1 });
  }
});

test('"Mijn cijfers" opens and closes on a phone, brings the cards into view and keeps the focus', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'desktop', 'always open on a wide screen');
  await openCards(page, '#s=5555555555&l=nl&v=1');
  await expect(page.locator('.grades-body')).toBeHidden();
  await expect(count(page)).toBeInViewport();
  await toggle(page).focus();
  await page.keyboard.press('Enter');
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle(page)).toBeFocused();
  await expect(page.locator('#group-now')).toBeInViewport({ ratio: 1 });
  await press(page, 'techniek', 1);
  await expect(page.locator('.prof.is-fresh').first()).toBeInViewport();
  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.grades-body')).toBeHidden();
  await expect.poll(() => hash(page)).toBe('#s=5555555565&l=nl');
});

test('on a wide screen "Mijn cijfers" is always open and stays in view beside the cards', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'wide screens');
  for (const size of [{ width: 900, height: 700 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    await openCards(page, '#l=nl');
    await expect(toggle(page)).toBeHidden();
    await page.evaluate(() => window.scrollTo(0, 1200));
    await row(page, 'kunst').locator('.is-plus').click();
    await expect(change(page)).toHaveText(/^🎨 7 /);
    expect(await changeInView(page)).toBe(true);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);
  }
});

test('the buttons stop at 1 and 10 and keep the keyboard focus there', async ({ page }) => {
  await openCards(page, '#s=9222222222&l=nl&v=1');
  await openGrades(page);
  const plus = page.getByRole('button', { name: 'Wiskunde: één hoger' });
  await plus.focus();
  await page.keyboard.press('Enter');
  await expect(plus).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Enter');
  await expect(plus).toBeFocused();
  await expect(row(page, 'wiskunde').locator('.grade')).toHaveText('10');
  const minus = page.getByRole('button', { name: 'Kunst: één lager' });
  await minus.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Space');
  await expect(row(page, 'kunst').locator('.grade')).toHaveText('1');
  await expect(minus).toBeFocused();
});

test('a card opens the path of its profession on the first page, with the grades and the language', async ({ page }) => {
  await openCards(page, `#s=${MID}&l=nl&v=1`);
  await openGrades(page);
  await press(page, 'kunst', 1);
  if (await toggle(page).isVisible()) await toggle(page).click();
  await expect(card(page, 'dierenarts')).toHaveAttribute('href', `./#s=${MID.slice(0, 9)}5&g=dierenarts&l=nl&v=1`);
  const left = stepsIn(await card(page, 'dierenarts').locator('.prof-left').innerText());
  await card(page, 'dierenarts').click();
  await expect(page.locator('main.path h2')).toHaveText('Dierenarts');
  expect(new URL(page.url()).pathname).toBe('/');
  await expect.poll(() => hash(page)).toBe(`#s=${MID.slice(0, 9)}5&g=dierenarts&l=nl`);
  expect(stepsIn(await page.locator('.path-left').innerText())).toBe(left);
  for (const { subject } of PROFESSION_BY_ID.get('dierenarts')!.needs) {
    await expect(page.locator(`.stone[data-subject="${subject}"] .grade`)).toHaveText(MID.charAt(SUBJECT_IDS.indexOf(subject)));
  }
  await expect(page.locator('.link-notice')).toHaveCount(0);
  // Back to the cards, with the grades as they were.
  await page.goBack();
  await expect(page.locator('.prof')).toHaveCount(TOTAL_JOBS);
  await expect(row(page, 'kunst').locator('.grade')).toHaveText('5');
});

test('an old link applies its grades, its profession and its language', async ({ page }) => {
  // The address the earlier page with doors wrote.
  await openCards(page, '#s=8876677665&g=arts&l=nl');
  await openGrades(page);
  const grades = [...'8876677665'];
  await expect(page.locator('.grades-list .grade')).toHaveText(grades);
  await expectCardsMatch(page, decodeSliders('8876677665')!, 'an old link');
  await expect(page.locator('.prof-mine')).toHaveCount(1);
  await expect(card(page, 'arts').locator('.prof-mine')).toHaveText('Mijn beroep');
  await expect(page.locator('.link-notice')).toHaveText(/^Deze cijfers komen uit een link\./);
  expect(await hash(page)).toBe('#s=8876677665&g=arts&l=nl');

  await openCards(page, '#s=5555555555&l=ua');
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
  await expect(page.locator('main h2')).toHaveText('Усі професії');

  // Junk falls back to the default grades.
  await openCards(page, '#s=99&g=astronaut&l=xx');
  await expect.poll(() => hash(page)).toBe('#s=6666666666');
  await expect(page.locator('.prof-mine')).toHaveCount(0);
});

// Own grades travel with the view-switch marker (&v=1), which the page that opens drops
// from its address; grades from a shared link travel without it and keep their notice.
test('switching between "Alle beroepen" and "Mijn beroep" keeps the grades and the profession, both ways', async ({ page }) => {
  await openCards(page, `#s=${MID}&g=kok&l=nl`);
  await expect(page.locator('.link-notice')).toHaveCount(1);
  await openGrades(page);
  await press(page, 'wiskunde', 1);
  const own = `#s=8${MID.slice(1)}&g=kok&l=nl`;
  const toPath = navLink(page, 'index');
  await expect(toPath).toHaveText('Mijn beroep');
  await expect(toPath).toHaveAttribute('href', `./${own}&v=1`);
  if (await toggle(page).isVisible()) await toggle(page).click();
  await toPath.click();
  await expect(page.locator('main.path h2')).toHaveText('Kok');
  expect(new URL(page.url()).pathname).toBe('/');
  await expect(page.locator('.link-notice')).toHaveCount(0);
  await expect.poll(() => hash(page)).toBe(own);

  // A press on the path travels back too: art from 4 to 5 makes the cook possible.
  await page.locator('.stone[data-subject="kunst"] .is-plus').click();
  const moved = `#s=8${MID.slice(1, 9)}5&g=kok&l=nl`;
  const toCards = navLink(page, 'deuren');
  await expect(toCards).toHaveText('Alle beroepen');
  await expect(toCards).toHaveAttribute('href', `deuren.html${moved}&v=1`);
  await toCards.click();
  await expect(page.locator('.prof')).toHaveCount(TOTAL_JOBS);
  expect(new URL(page.url()).pathname).toBe('/deuren.html');
  await expect(page.locator('.link-notice')).toHaveCount(0);
  await expect.poll(() => hash(page)).toBe(moved);
  await expect(card(page, 'kok')).toHaveClass(/is-now/);
  await expect(card(page, 'kok').locator('.prof-mine')).toHaveCount(1);
});

test('grades from a shared link keep their notice across the switch, both ways', async ({ page }) => {
  const state = `#s=${MID}&g=kok&l=nl`;
  await openPath(page, state);
  await expect(page.locator('.link-notice')).toHaveCount(1);
  await expect(navLink(page, 'deuren')).toHaveAttribute('href', `deuren.html${state}`);
  await navLink(page, 'deuren').click();
  await expect(page.locator('.prof')).toHaveCount(TOTAL_JOBS);
  await expect(page.locator('.link-notice')).toHaveCount(1);
  expect(await hash(page)).toBe(state);

  await expect(navLink(page, 'index')).toHaveAttribute('href', `./${state}`);
  await navLink(page, 'index').click();
  await expect(page.locator('main.path')).toBeVisible();
  await expect(page.locator('.link-notice')).toHaveCount(1);
  expect(await hash(page)).toBe(state);

  // Once dismissed, the grades count as the user's own and the marker goes along.
  await page.locator('.link-notice-close').click();
  await expect(page.locator('.link-notice')).toHaveCount(0);
  await expect(navLink(page, 'deuren')).toHaveAttribute('href', `deuren.html${state}&v=1`);
  await navLink(page, 'deuren').click();
  await expect(page.locator('.prof')).toHaveCount(TOTAL_JOBS);
  await expect(page.locator('.link-notice')).toHaveCount(0);
  await expect.poll(() => hash(page)).toBe(state);
});

/** The words of the earlier page with doors, in each language. */
const DOORS: Readonly<Record<(typeof LANGS)[number], RegExp>> = { nl: /\bdeur/i, en: /\bdoor/i, ua: /двер/i };

for (const lang of LANGS) {
  test(`no lock, no closed state, no doors and no verdict (${lang})`, async ({ page }) => {
    for (const state of STATES) {
      await openState(page, state, lang);
      const words = await said(page);
      expect(words, state[0]).not.toMatch(NEVER[lang]);
      expect(words, state[0]).not.toMatch(DOORS[lang]);
      await expect(page.locator('.door, .door-badge, .is-closed')).toHaveCount(0);
    }
    await page.locator('.help-btn').click();
    const dialog = page.locator('.about-dialog');
    await expect(dialog).toBeVisible();
    const words = await dialog.innerText();
    expect(words, '"How it works"').not.toMatch(NEVER[lang]);
    expect(words, '"How it works"').not.toMatch(DOORS[lang]);
  });

  test(`no accessibility issues (${lang})`, async ({ page }) => {
    for (const state of STATES) {
      await openState(page, state, lang);
      expect(await a11yIssues(page), state[0]).toEqual([]);
    }
    await page.locator('.help-btn').click();
    await expect(page.locator('.about-dialog')).toBeVisible();
    expect(await a11yIssues(page), '"How it works"').toEqual([]);
  });
}

async function checkSizes(page: Page, screens: readonly { width: number; height: number }[], font: string): Promise<void> {
  for (const size of screens) {
    await page.setViewportSize(size);
    for (const lang of LANGS) {
      for (const state of STATES) {
        await openState(page, state, lang);
        expect(await sizes(page), `${size.width}x${size.height}, ${lang}, ${state[0]}, ${font}`).toEqual({ sideways: 0, small: [], out: [], targets: [] });
      }
    }
  }
}

test('phones: nothing scrolls sideways, no text under 14px, no target under 44px', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'desktop', 'phone sizes');
  test.setTimeout(120_000);
  await checkSizes(page, PHONES, 'system font');
});

test('phones with a wide system font: the same sizes hold', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'desktop', 'phone sizes');
  test.setTimeout(120_000);
  await useWideFont(page);
  await openCards(page);
  await expectWideFont(page);
  await checkSizes(page, PHONES, 'wide font');
});

test('desktop and tablet: nothing scrolls sideways, and the sizes hold', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'wide screens');
  test.setTimeout(120_000);
  await checkSizes(page, [{ width: 768, height: 1024 }, { width: 900, height: 700 }, { width: 1280, height: 800 }], 'system font');
});
