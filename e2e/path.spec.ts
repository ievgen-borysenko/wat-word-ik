import type { Page } from '@playwright/test';
import { PROFESSIONS, PROFESSION_BY_ID } from '../src/data/professions';
import { evaluate, openSet, uniformSliders } from '../src/engine/scoring';
import { GRADE_MAX, GRADE_MIN, SUBJECT_IDS, type Profession, type Sliders } from '../src/engine/types';
import { TOTAL_JOBS, a11yIssues, expect, expectArialFont, expectWideFont, hash, navLink, openPath, test, useArialFont, useWideFont } from './fixtures';
import { LANGS, NEVER, PHONES, readable, said, sizes, stepsIn } from './primary';

// The path page (index.html): choose a profession, then see the way to it, one stop per
// school subject. Runs in Chromium, and in WebKit where it is installed (E2E_WEBKIT=1,
// see playwright.config.ts).

const job = (page: Page, id: string) => page.locator(`.job[data-id="${id}"]`);
const stone = (page: Page, subject: string) => page.locator(`.stone[data-subject="${subject}"]`);
const left = (page: Page) => page.locator('.path-left');
const kok = PROFESSION_BY_ID.get('kok')!;

/** The states of the page that differ in words or layout, as hash and what to do then. */
const STATES: readonly (readonly [name: string, hash: string, act?: (page: Page) => Promise<void>])[] = [
  ['picker', ''],
  ['picker, one field', '', (page) => page.locator('.pick-field').nth(2).click()],
  ['picker, grades from a link', '#s=1111111111'],
  ['path, low grades', '#s=1111111111&g=chirurg&v=1'],
  ['path, grades from a link', '#s=4444444444&g=wetenschapper'],
  ['path, a long name', '#s=6666666666&g=elektrotechnisch-ingenieur&v=1'],
  ['path, past the flags', '#s=aaaaaaaaaa&g=grafisch-vormgever&v=1'],
  ['path, every open profession shown', '#s=8888888888&g=chirurg&v=1', (page) => page.locator('.chip.is-more').click()],
  ['path, finished', '#s=5555555555&g=kok&v=1'],
  ['path, no grades needed', '#g=schoonmaker'],
];

async function openState(page: Page, [, hashPart, act]: (typeof STATES)[number], lang: string): Promise<void> {
  await openPath(page, `${hashPart || '#'}${hashPart ? '&' : ''}l=${lang}`);
  await act?.(page);
}

test('the first screen: one line of explanation, all professions as cards, and how many are possible now', async ({ page }) => {
  await openPath(page, '#l=nl');
  await expect(page.locator('main h2')).toHaveText('Wat lijkt je leuk?');
  await expect(page.locator('.pick-sub')).toHaveText('Tik op een beroep. Je ziet de weg ernaartoe.');
  await expect(page.locator('.job')).toHaveCount(TOTAL_JOBS);
  for (const text of await page.locator('.job').allInnerTexts()) expect(text).toMatch(/\S\s+\S/);
  const now = page.locator('.now-link');
  await expect(now).toContainText(`${openSet(PROFESSIONS, uniformSliders(6)).size} beroepen kunnen nu al`);
  await expect(now).toHaveAttribute('href', 'deuren.html#s=6666666666&l=nl&v=1');
  // In view at once, before the cards.
  await expect(now).toBeInViewport();
  expect((await now.boundingBox())!.y).toBeLessThan((await page.locator('.job').first().boundingBox())!.y);
  await now.click();
  await expect(page.locator('.prof')).toHaveCount(TOTAL_JOBS);
  await expect(page.locator('.prof.is-now')).toHaveCount(openSet(PROFESSIONS, uniformSliders(6)).size);
});

test('a kind of work narrows the cards, and "Alles" brings them back', async ({ page }) => {
  await openPath(page, '#l=nl');
  await page.getByRole('button', { name: 'Zorg', exact: true }).click();
  const care = PROFESSIONS.filter((p) => p.field === 'care').map((p) => p.id).sort();
  await expect(page.locator('.job')).toHaveCount(care.length);
  expect((await page.locator('.job').evaluateAll((els) => els.map((e) => e.getAttribute('data-id')))).sort()).toEqual(care);
  await page.getByRole('button', { name: 'Alles', exact: true }).click();
  await expect(page.locator('.job')).toHaveCount(TOTAL_JOBS);
});

test('a card opens the path; Back and "Ander beroep" return to the cards, with the grades kept', async ({ page }) => {
  await openPath(page, '#l=nl');
  await job(page, 'kok').scrollIntoViewIfNeeded();
  const top = await page.evaluate(() => window.scrollY);
  await job(page, 'kok').click();
  await expect(page.locator('main.path h2')).toHaveText('Kok');
  await expect(page.locator('main.path h2')).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect.poll(() => hash(page)).toBe('#s=6666666666&g=kok&l=nl');
  await expect(page.locator('.stone')).toHaveCount(kok.needs.length);
  // From 6 to 4: one step short of the 5 it needs.
  await stone(page, 'kunst').locator('.step-btn').first().click();
  await stone(page, 'kunst').locator('.step-btn').first().click();
  await expect(left(page)).toHaveText('Nog 1 stap op je weg');

  await page.goBack();
  await expect(page.locator('.job')).toHaveCount(TOTAL_JOBS);
  await expect(job(page, 'kok')).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(top);
  await expect.poll(() => hash(page)).toBe('#s=6666666664&l=nl');
  await expect(page.locator('.link-notice')).toHaveCount(0);

  await page.goForward();
  await expect(left(page)).toHaveText('Nog 1 stap op je weg');
  await page.getByRole('button', { name: 'Ander beroep' }).click();
  await expect(page.locator('.job')).toHaveCount(TOTAL_JOBS);
  await expect.poll(() => hash(page)).toBe('#s=6666666664&l=nl');
});

test('an old link opens and applies its grades, with and without a profession', async ({ page }) => {
  // The address the earlier first page wrote.
  await openPath(page, '#s=8876677665&g=arts&l=nl');
  await expect(page.locator('main.path h2')).toHaveText('Arts');
  const grades: Partial<Record<string, string>> = { biologie: '6', scheikunde: '7', natuurkunde: '8', nederlands: '6' };
  for (const { subject } of PROFESSION_BY_ID.get('arts')!.needs) {
    await expect(stone(page, subject).locator('.grade'), subject).toHaveText(grades[subject] ?? '');
  }
  await expect(page.locator('.link-notice')).toHaveText(/^Deze cijfers komen uit een link\./);
  expect(await hash(page)).toBe('#s=8876677665&g=arts&l=nl');

  await openPath(page, '#s=aaaaaaaaaa');
  await expect(page.locator('.now-link')).toContainText(`${TOTAL_JOBS} jobs`);

  // Junk falls back to the picker and the default grades.
  await openPath(page, '#s=99&g=astronaut&l=xx');
  await expect(page.locator('.job')).toHaveCount(TOTAL_JOBS);
  await expect.poll(() => hash(page)).toBe('#s=6666666666');
});

test('Back from a pasted link brings the child\'s own grades back, Forward the link\'s', async ({ page }) => {
  await openPath(page, '#l=nl');
  await job(page, 'kok').click();
  await page.locator('.is-plus').first().click();
  const own = '#s=6676666666&g=kok&l=nl';
  await expect.poll(() => hash(page)).toBe(own);

  // The same tab, another hash: no page load.
  await page.evaluate(() => { location.hash = '#s=8888888888&g=arts&l=nl'; });
  await expect(page.locator('main.path h2')).toHaveText('Arts');
  await expect(page.locator('.link-notice')).toBeVisible();
  // A press on the link's path stays with the link.
  await page.locator('.is-plus').first().click();
  await expect.poll(() => hash(page)).toBe('#s=8889888888&g=arts&l=nl');

  await page.goBack();
  await expect(page.locator('main.path h2')).toHaveText('Kok');
  await expect(stone(page, 'scheikunde').locator('.grade')).toHaveText('7');
  await expect(page.locator('.link-notice')).toHaveCount(0);
  // Longer than the page waits before it writes the address.
  await page.waitForTimeout(400);
  expect(await hash(page)).toBe(own);

  await page.goForward();
  await expect(page.locator('main.path h2')).toHaveText('Arts');
  await expect.poll(() => hash(page)).toBe('#s=8889888888&g=arts&l=nl');

  // Two steps back: the cards, still with the child's own grades.
  await page.goBack();
  await page.goBack();
  await expect(page.locator('.job')).toHaveCount(TOTAL_JOBS);
  await page.waitForTimeout(400);
  expect(await hash(page)).toBe('#s=6676666666&l=nl');
});

test('after a reload a jump back over a pasted link and Forward keep the newest own grades', async ({ page }) => {
  await openPath(page, '#l=nl');
  await job(page, 'kok').click();
  await page.locator('.is-plus').first().click();
  const own = '#s=6676666666&g=kok&l=nl';
  await expect.poll(() => hash(page)).toBe(own);
  await page.evaluate(() => { location.hash = '#s=8888888888&g=arts&l=nl'; });
  await expect(page.locator('main.path h2')).toHaveText('Arts');
  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.locator('main.path h2')).toHaveText('Arts');

  await page.evaluate(() => history.go(-2));
  await expect(page.locator('.job')).toHaveCount(TOTAL_JOBS);
  await page.waitForTimeout(400);
  await page.goForward();
  await expect(page.locator('main.path h2')).toHaveText('Kok');
  await expect(stone(page, 'scheikunde').locator('.grade')).toHaveText('7');
  await page.waitForTimeout(400);
  expect(await hash(page)).toBe(own);
});

test('the notice of a pasted link comes back with it, and not for a link without grades', async ({ page }) => {
  await openPath(page, '#l=nl');
  const notice = page.locator('.link-notice');
  await page.evaluate(() => { location.hash = '#s=8888888888&g=arts&l=nl'; });
  await expect(notice).toBeVisible();
  await page.waitForTimeout(400);
  await page.goBack();
  await expect(page.locator('.job')).toHaveCount(TOTAL_JOBS);
  await expect(notice).toHaveCount(0);
  await page.goForward();
  await expect(notice).toBeVisible();
  await expect(navLink(page, 'deuren')).toHaveAttribute('href', 'deuren.html#s=8888888888&g=arts&l=nl');
  await page.goBack();
  await expect(page.locator('.job')).toHaveCount(TOTAL_JOBS);
  await page.evaluate(() => { location.hash = '#g=arts&l=nl'; });
  await expect(page.locator('main.path h2')).toHaveText('Arts');
  await expect(notice).toHaveCount(0);
});

test('the state survives a reload, and the notice of a link stays put while the child presses', async ({ page }) => {
  await openPath(page, '#s=4444444444&g=kok&l=nl');
  const notice = page.locator('.link-notice');
  await expect(notice).toBeVisible();
  const plus = stone(page, 'kunst').locator('.is-plus');
  const before = await plus.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  await plus.click();
  await expect(stone(page, 'kunst').locator('.grade')).toHaveText('5');
  // Nothing moves under the finger.
  expect(await plus.evaluate((el) => el.getBoundingClientRect().top + window.scrollY)).toBe(before);
  await expect(notice).toBeVisible();
  await notice.getByRole('button').click();
  await expect(notice).toHaveCount(0);

  await expect.poll(() => hash(page)).toBe('#s=4444444445&g=kok&l=nl');
  await page.reload();
  await expect(stone(page, 'kunst').locator('.grade')).toHaveText('5');
  await expect(left(page)).toHaveText('Nog 2 stappen op je weg');
  await expect(notice).toHaveCount(0);
});

test('the way can be walked to its end: the last step says so, and new professions show', async ({ page }) => {
  await openPath(page, '#s=4444444444&g=kok&l=nl');
  await expect(page.locator('.stone.is-here')).toHaveAttribute('data-subject', 'scheikunde');
  for (let n = 3; n > 0; n--) {
    await expect(left(page)).toHaveText(n === 1 ? 'Nog 1 stap op je weg' : `Nog ${n} stappen op je weg`);
    await page.locator('.stone.is-here .is-plus').click();
  }
  await expect(left(page)).toHaveText('🎉 Je bent er!');
  await expect(page.locator('.stone.is-here')).toHaveCount(0);
  await expect(page.locator('.stone-left')).toHaveText(['✓ gehaald', '✓ gehaald', '✓ gehaald']);
  // Past the flag the stop still answers.
  await stone(page, 'kunst').locator('.is-plus').click();
  await expect(stone(page, 'kunst').locator('.stone-left')).toHaveText('✓ 1 extra');
  // Screen readers hear the grade and the steps once the presses rest.
  await expect(page.locator('main [aria-live]')).toHaveText('Kunst: 6. Je bent er!');

  // The hairdresser needs art 6 and Dutch 5: the next + in Dutch would open it. From its own path.
  await openPath(page, '#s=4444444446&g=grafisch-vormgever&l=nl&v=1');
  await stone(page, 'nederlands').locator('.is-plus').click();
  await expect(page.locator('.chip.is-fresh')).toHaveText(/Kapper\s+nieuw$/);
  await page.locator('.chip.is-fresh').click();
  await expect(page.locator('main.path h2')).toHaveText('Kapper');
  await expect(left(page)).toHaveText(/Je bent er!/);
});

test('no press moves the buttons: the line with the steps left keeps its height up to the end', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'desktop', 'phone sizes');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // A font that measures the same on every platform.
  await useArialFont(page);
  await openPath(page);
  await expectArialFont(page);
  const p = PROFESSION_BY_ID.get('arts')!;
  for (const size of PHONES) {
    await page.setViewportSize(size);
    for (const lang of LANGS) {
      await openPath(page, `#s=4444444444&g=${p.id}&l=${lang}&v=1`);
      const last = page.locator('.stone').last();
      const top = () => last.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
      const before = await top();
      for (let n = gradesOf(p, 4).stepsToOpen; n > 0; n--) {
        await page.locator('.stone.is-here .is-plus').click();
        expect(await top(), `${size.width}x${size.height}, ${lang}, ${n - 1} steps left`).toBe(before);
      }
      await expect(left(page)).toHaveClass(/is-done/);
    }
  }
});

test('a stop is as high at every grade, for every subject', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'desktop', 'phone sizes');
  test.setTimeout(120_000);
  await useArialFont(page);
  await openPath(page);
  await expectArialFont(page);
  // As few professions as have all the subjects between them.
  const todo = new Set<string>(SUBJECT_IDS);
  const chosen = PROFESSIONS.filter((p) => p.needs.filter((n) => todo.delete(n.subject)).length > 0);
  expect(todo.size).toBe(0);
  for (const size of PHONES) {
    await page.setViewportSize(size);
    for (const lang of LANGS) {
      for (const p of chosen) {
        const heights = new Set<string>();
        for (const grade of ['1', '4', '5', '6', '7', '8', '9', 'a']) {
          await openPath(page, `#s=${grade.repeat(SUBJECT_IDS.length)}&g=${p.id}&l=${lang}&v=1`);
          heights.add((await page.locator('.stone').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))).join(' '));
        }
        expect([...heights], `${size.width}x${size.height}, ${lang}, ${p.id}`).toHaveLength(1);
      }
    }
  }
});

test('a profession without subjects is there at once, and says what counts', async ({ page }) => {
  await openPath(page, '#s=1111111111&g=schoonmaker&l=nl&v=1');
  await expect(left(page)).toHaveText('🎉 Je bent er!');
  await expect(page.locator('.stone')).toHaveCount(0);
  await expect(page.locator('.path-plain')).toContainText('betrouwbaar');
});

test('the buttons stop at 1 and 10 and keep the keyboard focus there', async ({ page }) => {
  await openPath(page, '#s=9999999992&g=kapper&l=nl&v=1');
  const plus = page.getByRole('button', { name: 'Nederlands: één hoger' });
  await plus.focus();
  await page.keyboard.press('Enter');
  await expect(plus).toHaveAttribute('aria-disabled', 'true');
  await expect(plus).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(stone(page, 'nederlands').locator('.grade')).toHaveText('10');
  const minus = page.getByRole('button', { name: 'Kunst: één lager' });
  await minus.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Space');
  await expect(stone(page, 'kunst').locator('.grade')).toHaveText('1');
  await expect(minus).toBeFocused();
});

function gradesOf(p: Profession, grade: number, over: Partial<Sliders> = {}) {
  return evaluate(p, { ...uniformSliders(grade), ...over });
}

for (const grade of [4, 5, 6, 7]) {
  test(`all grades ${grade}: every press on every path shows, and the steps are the engine's`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'phone sizes');
    test.setTimeout(240_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // The larger phone for the even grades, the smaller one for the odd ones.
    await page.setViewportSize(PHONES[grade % 2]!);
    let presses = 0;
    for (const p of PROFESSIONS) {
      await openPath(page, `#s=${String(grade).repeat(SUBJECT_IDS.length)}&g=${p.id}&l=nl&v=1`);
      let seen = await readable(page, '.path-left');
      expect(stepsIn(seen.status), `${p.id} at ${grade}`).toBe(gradesOf(p, grade).stepsToOpen);
      expect((await page.locator('.stone-left').allTextContents()).map(stepsIn), `${p.id} at ${grade}`).toEqual(p.needs.map((n) => Math.max(0, n.min - grade)));
      for (const { subject, min } of p.needs) {
        let have = grade;
        for (const by of [1, -1, -1, 1]) {
          const next = have + by;
          if (next < GRADE_MIN || next > GRADE_MAX) throw new Error(`grade ${next}`);
          const button = stone(page, subject).locator('.step-btn').nth(by === 1 ? 1 : 0);
          await button.scrollIntoViewIfNeeded();
          seen = await readable(page, '.path-left');
          await button.click();
          await expect(stone(page, subject).locator('.grade')).toHaveText(String(next));
          const now = await readable(page, '.path-left');
          const where = `${p.id}, ${subject} from ${have} to ${next}, the rest ${grade}`;
          presses++;
          expect(now.all, `nothing readable changed: ${where}`).not.toBe(seen.all);
          // Not only the grade itself: the steps left, or how far past the flag.
          expect(now.rest, `only the grade changed: ${where}`).not.toBe(seen.rest);
          expect(now.statusReadable, `the steps left are out of view: ${where}`).toBe(true);
          expect(stepsIn(now.status), where).toBe(gradesOf(p, grade, { [subject]: next }).stepsToOpen);
          // Up to the flag, every press changes the steps of the whole path.
          if (Math.min(have, next) < min) expect(now.status, where).not.toBe(seen.status);
          have = next;
        }
      }
    }
    expect(presses).toBe(4 * PROFESSIONS.reduce((n, p) => n + p.needs.length, 0));
  });
}

for (const lang of LANGS) {
  test(`no lock, no closed state and no verdict on the path page (${lang})`, async ({ page }) => {
    for (const state of STATES) {
      await openState(page, state, lang);
      expect(await said(page), `${state[0]}`).not.toMatch(NEVER[lang]);
      await expect(page.locator('.door, .door-badge, .is-closed')).toHaveCount(0);
    }
    await page.locator('.help-btn').click();
    await expect(page.locator('.about-dialog')).toBeVisible();
    expect(await page.locator('.about-dialog').innerText(), '"How it works"').not.toMatch(NEVER[lang]);
  });

  test(`no accessibility issues on the path page (${lang})`, async ({ page }) => {
    for (const state of STATES) {
      await openState(page, state, lang);
      expect(await a11yIssues(page), state[0]).toEqual([]);
    }
    await page.locator('.help-btn').click();
    await expect(page.locator('.about-dialog')).toBeVisible();
    expect(await a11yIssues(page), '"How it works"').toEqual([]);
  });
}

async function checkSizes(page: Page, font: string): Promise<void> {
  for (const size of PHONES) {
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
  await checkSizes(page, 'system font');
});

test('phones with a wide system font: the same sizes hold', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'desktop', 'phone sizes');
  test.setTimeout(120_000);
  await useWideFont(page);
  await openPath(page);
  await expectWideFont(page);
  await checkSizes(page, 'wide font');
});

test('desktop and tablet: nothing scrolls sideways, and the sizes hold', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'wide screens');
  for (const size of [{ width: 768, height: 1024 }, { width: 900, height: 700 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    for (const lang of LANGS) {
      for (const state of STATES) {
        await openState(page, state, lang);
        expect(await sizes(page), `${size.width}x${size.height}, ${lang}, ${state[0]}`).toEqual({ sideways: 0, small: [], out: [], targets: [] });
      }
    }
  }
});

test('"How it works" opens from the header and the footer and gives the focus back', async ({ page }) => {
  await openPath(page, '#g=kok&l=nl');
  for (const selector of ['.help-btn', '.path-footer .link-btn']) {
    await page.locator(selector).click();
    const dialog = page.getByRole('dialog', { name: 'Hoe het werkt' });
    await expect(dialog).toContainText('Elk vak is een halte op je weg.');
    await expect(dialog).toContainText('demodata');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.locator(selector)).toBeFocused();
  }
});

test('reduced motion: a press moves nothing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPath(page, '#s=4444444444&g=kok&l=nl&v=1');
  await page.locator('.is-plus').first().click();
  await expect(page.locator('.pop')).toHaveCSS('animation-name', 'none');
});
