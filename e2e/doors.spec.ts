import type { Page } from '@playwright/test';
import {
  TOTAL_TILES,
  applyPreset,
  cutSummaryLine,
  expect,
  expectArialFont,
  expectWideFont,
  fromLinkNotice,
  hash,
  openApp,
  seriousA11yIssues,
  settle,
  sliders,
  test,
  useArialFont,
  useWideFont,
} from './fixtures';

// The doors view (deuren.html): the same sliders, data and engine as the floors view,
// shown as a street of doors grouped by field.

/** Maths 7, physics 6, chemistry 5, biology 7, Dutch 7, English 6, history 7, geography 6, technology 7, art 4. */
const MID = '7657767674';

async function openDoors(page: Page, hashPart = ''): Promise<void> {
  if (page.url() !== 'about:blank') await page.goto('about:blank');
  await page.goto(`/deuren.html${hashPart}`);
  await expect(page.locator('.door')).toHaveCount(TOTAL_TILES);
}

const counter = (page: Page) => page.locator('.doors-summary .counts-text');
const stepLine = (page: Page) => page.locator('.doors-summary .door-step');
const doors = (page: Page, state: 'open' | 'ajar' | 'closed') => page.locator(`.door.is-${state}`);

test('lowest sliders: the no-diploma doors are open and there is a next step', async ({ page }) => {
  await openDoors(page, '#s=1111111111&l=nl');
  await expect(doors(page, 'open')).toHaveCount(5);
  await expect(counter(page)).toHaveText('5 deuren open');
  await expect(stepLine(page)).toHaveText(/^Volgende deur: .+, nog \d+ punten erbij\.$/);
  // Five groups by field, never floors.
  await expect(page.locator('.block')).toHaveCount(5);
  await expect(page.locator('.floor')).toHaveCount(0);
});

test('mixed grades: open, almost open with the one subject that opens it, and the cheapest step', async ({ page }) => {
  await openDoors(page, `#s=${MID}&l=nl`);
  await expect(counter(page)).toHaveText('15 deuren open · bij 2 mist nog 1 punt');
  await expect(stepLine(page)).toHaveText('+1 voor Kunst opent nog 2 deuren.');
  await expect(doors(page, 'ajar')).toHaveCount(2);
  for (const id of ['kok', 'meubelmaker']) {
    const door = page.locator(`.door[data-id="${id}"]`);
    await expect(door).toHaveClass(/is-ajar/);
    // Under the door, and as the mark on the door (drawn by CSS from data-step).
    await expect(door.locator('.door-key')).toHaveText('+1 Kunst');
    await expect(door.locator('.door-badge')).toHaveAttribute('data-step', '+1🎨');
    await expect(door).toHaveAttribute('aria-label', /^[^:]+: bijna open: \+1 Kunst(\. .+)?$/);
  }
  await expect(page.locator('.door[data-id="arts"]')).toHaveAttribute('aria-label', 'Arts: nog niet open');

  // Taking the step opens exactly the doors it promised.
  await sliders(page).nth(9).focus();
  await page.keyboard.press('ArrowRight');
  await expect(counter(page)).toHaveText(/^17 deuren open · /);
});

test('all sliders 10: every door is open, said as a fact', async ({ page }) => {
  await openDoors(page, '#s=aaaaaaaaaa&l=nl');
  await expect(doors(page, 'open')).toHaveCount(TOTAL_TILES);
  await expect(counter(page)).toHaveText('Alle 36 deuren zijn open');
  await expect(stepLine(page)).toHaveText('Tik op een deur en kijk wat dat werk is.');
});

test('the presets move the doors as they move the building', async ({ page }) => {
  await openDoors(page);
  await applyPreset(page, 3);
  await expect(doors(page, 'open')).toHaveCount(5);
  await applyPreset(page, 9);
  await expect(doors(page, 'open')).toHaveCount(TOTAL_TILES);
});

test('a door opens the profession card with level and pay; Escape gives focus back to the door', async ({ page }) => {
  await openDoors(page, `#s=${MID}&l=nl`);
  const door = page.locator('.door[data-id="kok"]');
  await door.focus();
  await page.keyboard.press('Enter');
  const card = page.getByRole('dialog');
  await expect(card).toBeVisible();
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('Kok');
  await expect(card.locator('.state-pill')).toHaveText('bijna open: +1 Kunst');
  await expect(card.locator('.card-floor')).toContainText('mbo 2-3');
  await expect(card.locator('.card-pay')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  await expect(door).toBeFocused();
});

test('"from the goal" works here too: the sliders mark what the goal needs', async ({ page }) => {
  await openDoors(page, `#s=${MID}&l=nl`);
  await page.locator('.door[data-id="arts"]').click();
  await page.getByRole('dialog').locator('.goal-btn').click();
  await page.keyboard.press('Escape');
  await expect.poll(() => hash(page)).toBe(`#s=${MID}&g=arts&l=nl`);
  await expect(page.locator('.door.is-goal')).toHaveCount(1);
  await expect(page.locator('.goal-need')).toHaveCount(4);
  await expect(page.locator('.goal-banner, .summary-goal').filter({ visible: true })).toHaveText(/Doel: Arts/);
});

test('the language switch changes the words and the order inside a group', async ({ page }) => {
  await openDoors(page, `#s=${MID}&l=nl`);
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(counter(page)).toHaveText('15 doors open · 2 need 1 more point');
  await expect(stepLine(page)).toHaveText('+1 in Art opens 2 more doors.');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB');
  await expect(page.locator('#field-care')).toHaveText('Care and health');

  await page.getByRole('button', { name: 'UA', exact: true }).click();
  await expect(counter(page)).toHaveText('Відчинені двері: 15 · бракує 1 бала: 2');
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
  // Alphabetical in the page language: the first door of "care" differs between nl and ua.
  const first = page.locator('.field-care .door').first();
  await expect(first).toHaveAttribute('data-id', 'verzorgende');
  await page.getByRole('button', { name: 'NL', exact: true }).click();
  await expect(first).toHaveAttribute('data-id', 'apotheker');
});

// Own grades travel with the view-switch marker (&v=1), which the page that opens drops
// from its address; grades from a shared link travel without it and keep their notice.
test('the link to the other view keeps the hash, both ways', async ({ page }) => {
  // Grades from a shared link first; a slider move makes them the user's own.
  await openDoors(page, `#s=${MID}&g=kok&l=nl`);
  await expect(fromLinkNotice(page)).toHaveCount(1);
  await sliders(page).nth(0).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.from-link')).toHaveCount(0);
  const own = `#s=8${MID.slice(1)}&g=kok&l=nl`;
  const toFloors = page.locator('a.other-view');
  await expect(toFloors).toHaveText('Bekijk als gebouw');
  await expect(toFloors).toHaveAttribute('href', `./${own}&v=1`);
  await toFloors.click();
  await expect(page.locator('.tile')).toHaveCount(TOTAL_TILES);
  expect(new URL(page.url()).pathname).toBe('/');
  await expect(page.locator('.from-link')).toHaveCount(0);
  await expect.poll(() => hash(page)).toBe(own);
  await expect(sliders(page).nth(0)).toHaveValue('8');
  await expect(sliders(page).nth(9)).toHaveValue('4');
  await expect(page.locator('.tile.is-goal')).toHaveCount(1);

  // A slider change on the floors view travels back too.
  await sliders(page).nth(9).focus();
  await page.keyboard.press('ArrowRight');
  const moved = `#s=8${MID.slice(1, 9)}5&g=kok&l=nl`;
  const toDoors = page.locator('a.other-view');
  await expect(toDoors).toHaveText('Bekijk als deuren');
  await expect(toDoors).toHaveAttribute('href', `deuren.html${moved}&v=1`);
  await toDoors.click();
  await expect(page.locator('.door')).toHaveCount(TOTAL_TILES);
  expect(new URL(page.url()).pathname).toBe('/deuren.html');
  await expect(page.locator('.from-link')).toHaveCount(0);
  await expect.poll(() => hash(page)).toBe(moved);
  await expect(page.locator('.door[data-id="kok"]')).toHaveClass(/is-open/);
});

test('grades from a shared link keep their notice across the switch, both ways', async ({ page }) => {
  const state = `#s=${MID}&g=kok&l=nl`;
  await openApp(page, state);
  await expect(fromLinkNotice(page)).toHaveCount(1);
  await expect(page.locator('a.other-view')).toHaveAttribute('href', `deuren.html${state}`);
  await page.locator('a.other-view').click();
  await expect(page.locator('.door')).toHaveCount(TOTAL_TILES);
  await expect(fromLinkNotice(page)).toHaveCount(1);
  expect(await hash(page)).toBe(state);

  await expect(page.locator('a.other-view')).toHaveAttribute('href', `./${state}`);
  await page.locator('a.other-view').click();
  await expect(page.locator('.tile')).toHaveCount(TOTAL_TILES);
  await expect(fromLinkNotice(page)).toHaveCount(1);
  expect(await hash(page)).toBe(state);

  // Once dismissed, the grades count as the user's own and the marker goes along.
  await fromLinkNotice(page).locator('.from-link-close').click();
  await expect(page.locator('a.other-view')).toHaveAttribute('href', `deuren.html${state}&v=1`);
  await page.locator('a.other-view').click();
  await expect(page.locator('.door')).toHaveCount(TOTAL_TILES);
  await expect(page.locator('.from-link')).toHaveCount(0);
  await expect.poll(() => hash(page)).toBe(state);
});

/** Starts recording the doors that get a swing class; read the list with `swungDoors`. */
async function recordSwings(page: Page): Promise<void> {
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { swung: string[] }).swung = seen;
    new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target as HTMLElement;
        for (const cls of ['is-opening', 'is-closing']) {
          if (el.classList.contains(cls)) seen.push(`${el.dataset['id']} ${cls}`);
        }
      }
    }).observe(document.querySelector('.street') as Node, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
}
const swungDoors = (page: Page) => page.evaluate(() => [...new Set((window as unknown as { swung: string[] }).swung)].sort());

test('each state has its own mark, word and accessible name, and the legend shows all three', async ({ page }) => {
  await openDoors(page, `#s=${MID}&l=nl`);
  const open = await doors(page, 'open').count();
  const closed = await doors(page, 'closed').count();
  expect(open + closed + 2).toBe(TOTAL_TILES);
  // One mark per door, of its own state: a check, the step, a lock.
  await expect(page.locator('.door.is-open > .door-shape > .door-badge.is-open')).toHaveCount(open);
  await expect(page.locator('.door.is-ajar > .door-shape > .door-badge.is-ajar')).toHaveCount(2);
  await expect(page.locator('.door.is-closed > .door-shape > .door-badge.is-closed')).toHaveCount(closed);
  const mark = (state: string, pseudo: '::before' | '::after') =>
    page
      .locator(`.street .door-badge.is-${state}`)
      .first()
      .evaluate((el, p) => getComputedStyle(el, p).content, pseudo);
  expect(await mark('open', '::before')).toBe('"✓"');
  expect(await mark('ajar', '::before')).toBe('"+1🎨"');
  // The lock is drawn: a shackle and a body, no text.
  expect(await mark('closed', '::before')).toBe('""');
  expect(await mark('closed', '::after')).toBe('""');
  // Three different leaves: shut, ajar, wide open.
  const leaf = (state: string) =>
    doors(page, state as 'open' | 'ajar' | 'closed')
      .first()
      .locator('.door-leaf')
      .evaluate((el) => getComputedStyle(el).transform);
  expect(new Set([await leaf('open'), await leaf('ajar'), await leaf('closed')]).size).toBe(3);
  // The accessible name says the state in words.
  for (const [state, word] of [['open', 'open'], ['ajar', 'bijna open'], ['closed', 'nog niet open']] as const) {
    const labels = await doors(page, state).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
    for (const label of labels) expect(label).toMatch(new RegExp(`^[^:]+: ${word}(:|\\.|,|$)`));
  }
  // The legend: three small doors with a word each, above the street, instead of lines below it.
  const legend = page.getByRole('list', { name: 'Wat de deuren laten zien' });
  await expect(legend.getByRole('listitem')).toHaveText(['open', 'bijna open', 'nog niet open']);
  await expect(legend.locator('.door-badge')).toHaveCount(3);
  await expect(legend.locator('.door-badge.is-ajar')).toHaveAttribute('data-step', '+1');
  await expect(page.locator('.footer .legend')).toHaveCount(0);
});

test('a slider move swings the doors that change and shows the change by the counter', async ({ page }) => {
  await openDoors(page, `#s=${MID}&l=nl`);
  await recordSwings(page);
  // Nothing moves on the first render, nor without a change.
  await page.waitForTimeout(500);
  expect(await swungDoors(page)).toEqual([]);
  await expect(page.locator('.count-delta')).toHaveCount(0);

  await sliders(page).nth(9).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.count-delta')).toHaveText('+2 deuren');
  await expect.poll(() => swungDoors(page)).toEqual(expect.arrayContaining(['kok is-opening', 'meubelmaker is-opening']));
  // The change goes away once the doors rest.
  await expect(page.locator('.count-delta')).toHaveCount(0, { timeout: 4000 });

  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.count-delta')).toHaveText('-2 deuren');
  await expect.poll(() => swungDoors(page)).toEqual(expect.arrayContaining(['kok is-closing', 'meubelmaker is-closing']));
});

/**
 * After a preset that changes ten doors or more: the change by the counter ("+12 deuren")
 * does not touch the counter's words (the client rects of a Range over them), stays
 * inside the screen, and the first row of doors stays where it is when the change goes
 * away again. From 320 px phones, where its slot takes a line of its own after a long
 * counter, to a 1280 px desktop.
 */
async function checkDeltaBubble(page: Page, font: string): Promise<void> {
  const sizes = [{ width: 320, height: 568 }, { width: 360, height: 640 }, { width: 375, height: 812 }, { width: 1280, height: 800 }];
  for (const size of sizes) {
    await page.setViewportSize(size);
    for (const lang of ['nl', 'en', 'ua']) {
      for (const [from, grade] of [['3333333333', 6], ['aaaaaaaaaa', 3]] as const) {
        const where = `${size.width}x${size.height}, ${lang}, from ${from} to ${grade}, ${font}`;
        await openDoors(page, `#s=${from}&l=${lang}`);
        await applyPreset(page, grade);
        const bubble = page.locator('.count-delta');
        await expect(bubble, where).toHaveText(/^[+-]\d\d /);
        const measure = () => page.evaluate(() => {
          const range = document.createRange();
          range.selectNodeContents(document.querySelector('.doors-summary .counts-text') as Node);
          const b = (document.querySelector('.count-delta') as Element).getBoundingClientRect();
          const covered = [...range.getClientRects()].filter(
            (r) => r.width > 0 && r.left < b.right && b.left < r.right && r.top < b.bottom && b.top < r.bottom,
          ).length;
          const inside = b.left >= 0 && b.right <= document.documentElement.clientWidth;
          return { covered, inside, top: (document.querySelector('.door') as Element).getBoundingClientRect().top + window.scrollY };
        });
        // While it pops in, and once it stands still.
        expect((await measure()).covered, `the change covers the counter as it pops in (${where})`).toBe(0);
        await settle(page);
        const m = await measure();
        expect(m.covered, `the change covers the counter (${where})`).toBe(0);
        expect(m.inside, `the change stays inside the screen (${where})`).toBe(true);
        await expect(bubble, where).toHaveCount(0, { timeout: 5000 });
        const top = await page.locator('.door').first().evaluate((e) => e.getBoundingClientRect().top + window.scrollY);
        expect(top, `the first doors move when the change goes (${where})`).toBe(m.top);
      }
    }
  }
}

test('the change by the counter never covers its words and moves nothing', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'sets the sizes itself');
  // 24 rounds, each waiting for the change to go away.
  test.setTimeout(120_000);
  await checkDeltaBubble(page, 'system font');
});

test('with a wide system font the change by the counter never covers its words either', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'sets the sizes itself');
  // 24 rounds, each waiting for the change to go away.
  test.setTimeout(120_000);
  await useWideFont(page);
  await openDoors(page);
  await expectWideFont(page);
  await checkDeltaBubble(page, 'wide font');
});

test('reduced motion: the doors, the counter and the hint do not move', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDoors(page, '#l=nl');
  await expect(page.locator('.door-leaf').first()).toHaveCSS('transition-duration', '0s');
  await expect(page.locator('.drag-hint')).toHaveCSS('animation-name', 'none');
  await recordSwings(page);
  await applyPreset(page, 9);
  await expect(doors(page, 'open')).toHaveCount(TOTAL_TILES);
  expect(await swungDoors(page)).toEqual([]);
  await expect(page.locator('.count-delta')).toHaveCSS('animation-name', 'none');
  const running = await page.evaluate(() =>
    document
      .getAnimations()
      .map((a) => (a as CSSAnimation).animationName ?? '')
      .filter((n) => n !== ''),
  );
  expect(running).toEqual([]);
  for (const sel of ['.door-shape', '.door-frame', '.door-leaf', '.door-emoji']) {
    await expect(page.locator(sel).first()).toHaveCSS('animation-name', 'none');
    await expect(page.locator(sel).first()).toHaveCSS('transition-duration', '0s');
  }
});

/** Index of the slider row with the "drag me" hint, and the "+1 opens" line under each of the first three rows. */
const hintRow = (page: Page) =>
  page.evaluate(() => {
    const rows = [...document.querySelectorAll('.slider-row')];
    return {
      at: rows.findIndex((r) => r.querySelector('.drag-hint') !== null),
      opens: rows.slice(0, 3).map((r) => (r.querySelector('.slider-hint')?.textContent ?? '').trim() !== ''),
    };
  });

test('"drag me" shows on a slider whose +1 opens a door, until the first move, never with grades in the link', async ({ page }) => {
  await openDoors(page, '#l=en');
  const hint = page.locator('.drag-hint');
  await expect(hint).toHaveCount(1);
  await expect(hint).toBeVisible();
  await expect(hint).toHaveText('👇 Drag me!');
  // On the first of the top three sliders whose +1 opens a door (else the first).
  const start = await hintRow(page);
  const want = start.opens.indexOf(true);
  expect(start.at, `hint row, "+1 opens" under the top three: ${start.opens.join(', ')}`).toBe(Math.max(0, want));
  expect(want, 'at the default grades a top slider opens a door').toBeGreaterThanOrEqual(0);
  // It stays on that slider while the child looks around: a language switch, the help
  // dialog, a card, time.
  await page.getByRole('button', { name: 'NL', exact: true }).click();
  await page.locator('.help-btn').click();
  await page.keyboard.press('Escape');
  await page.locator('.door').first().click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  expect((await hintRow(page)).at, 'the hint moved to another slider').toBe(start.at);
  // Hidden from screen readers, never focused.
  await expect(hint).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('[aria-live] .drag-hint, .drag-hint[aria-live]')).toHaveCount(0);
  await sliders(page).nth(3).focus();
  await expect(hint).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await expect(hint).toHaveCount(0);

  // A preset hides it too.
  await openDoors(page, '#l=nl');
  await expect(page.locator('.drag-hint')).toHaveText('👇 Sleep mij!');
  await applyPreset(page, 3);
  await expect(page.locator('.drag-hint')).toHaveCount(0);

  // Grades in the link: no hint, on both views.
  await openDoors(page, `#s=${MID}&l=ua`);
  await expect(page.locator('.drag-hint')).toHaveCount(0);
  await openApp(page, `#s=${MID}&l=ua`);
  await expect(page.locator('.drag-hint')).toHaveCount(0);
  await openApp(page, '#l=ua');
  await expect(page.locator('.drag-hint')).toHaveText('👇 Потягни мене!');
});

for (const lang of ['nl', 'en', 'ua'] as const) {
  test(`no serious or critical accessibility issues: doors, card, "How it works" (${lang})`, async ({ page }) => {
    await openDoors(page, `#s=${MID}&l=${lang}`);
    expect(await seriousA11yIssues(page), 'doors').toEqual([]);

    await page.locator('.door.is-ajar').first().click();
    await expect(page.locator('.card-dialog')).toBeVisible();
    expect(await seriousA11yIssues(page), 'open card').toEqual([]);
    await page.keyboard.press('Escape');

    await page.locator('.help-btn').click();
    await expect(page.locator('.about-dialog')).toBeVisible();
    await expect(page.locator('.about-dialog')).not.toContainText(/verdieping|floor|поверх/i);
    expect(await seriousA11yIssues(page), '"How it works" dialog').toEqual([]);
  });
}

// Every screen: each door lies inside its group's block, never spilling below or beside it.
// Desktop from 1280 px wide: the slider column never scrolls; in Arial or Liberation Sans
// (the same metrics on every platform) the page does not scroll either, and in any other
// font it scrolls down by at most one row of doors (doors keep whole words, so a wide font
// can need one more row). A narrower desktop window (900-1024 px) may scroll down. Phones: every door shows its name, so the street is taller than the space
// above the slider panel: the page scrolls down, never sideways, and once scrolled to the
// end the last group of doors stands above the panel.
type FitFont = 'system font' | 'wide font' | 'Arial-width font';
async function checkDoorsFit(page: Page, desktop: boolean, font: FitFont): Promise<void> {
  const sizes = desktop
    ? [{ width: 900, height: 700 }, { width: 1024, height: 768 }, { width: 1280, height: 800 }, { width: 1366, height: 768 }]
    : [{ width: 390, height: 844 }, { width: 375, height: 812 }, { width: 360, height: 740 }, { width: 320, height: 700 }, { width: 375, height: 667 }, { width: 360, height: 640 }, { width: 320, height: 568 }];
  for (const size of sizes) {
    await page.setViewportSize(size);
    for (const lang of ['nl', 'en', 'ua']) {
      for (const state of [`#s=${MID}&l=${lang}`, `#s=8876677665&g=arts&l=${lang}`, `#s=4444444444&g=arts&l=${lang}`]) {
        await openDoors(page, state);
        const m = await page.evaluate(() => {
          const el = document.documentElement;
          const column = document.querySelector('.col-sliders');
          return {
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
            scrollHeight: el.scrollHeight,
            clientHeight: el.clientHeight,
            columnOverflow: column ? column.scrollHeight - column.clientHeight : 0,
            // One row of doors: the tallest door and the gap between two rows.
            doorRow:
              Math.max(...[...document.querySelectorAll('.door')].map((d) => d.getBoundingClientRect().height)) +
              parseFloat(getComputedStyle(document.querySelector('.doors') ?? el).rowGap || '0'),
            names: [...document.querySelectorAll('.door-name')].map((n) => {
              const r = n.getBoundingClientRect();
              return { width: r.width, height: r.height, right: r.right, text: n.textContent ?? '' };
            }),
            // How far each door reaches past the inside of its block's border, on any side.
            spills: [...document.querySelectorAll('.block')].flatMap((block) => {
              const b = block.getBoundingClientRect();
              const cs = getComputedStyle(block);
              const inner = {
                top: b.top + parseFloat(cs.borderTopWidth),
                right: b.right - parseFloat(cs.borderRightWidth),
                bottom: b.bottom - parseFloat(cs.borderBottomWidth),
                left: b.left + parseFloat(cs.borderLeftWidth),
              };
              return [...block.querySelectorAll('.door')].map((door) => {
                const d = door.getBoundingClientRect();
                const out = Math.max(inner.top - d.top, d.right - inner.right, d.bottom - inner.bottom, inner.left - d.left);
                return { id: (door as HTMLElement).dataset['id'] ?? '', out };
              });
            }),
          };
        });
        const where = `${size.width}x${size.height}, ${state}, ${font}`;
        expect(m.scrollWidth, `horizontal scroll (${where})`).toBeLessThanOrEqual(m.clientWidth);
        expect(m.spills, `doors (${where})`).toHaveLength(TOTAL_TILES);
        for (const s of m.spills) {
          expect(s.out, `door "${s.id}" spills out of its block (${where})`).toBeLessThanOrEqual(0.5);
        }
        if (desktop) {
          if (size.width >= 1280) {
            expect(m.columnOverflow, `slider column scroll (${where})`).toBeLessThanOrEqual(0);
            if (font === 'Arial-width font') {
              expect(m.scrollHeight, `page scroll (${where})`).toBeLessThanOrEqual(m.clientHeight);
            } else {
              expect(m.scrollHeight - m.clientHeight, `page scroll beyond one row of doors, ${m.doorRow}px (${where})`).toBeLessThanOrEqual(m.doorRow);
            }
          }
        } else {
          if (size.height >= 700) expect(await cutSummaryLine(page), `goal line cut (${where})`).toBeNull();
          // A name under every door, inside the screen.
          expect(m.names, `door names (${where})`).toHaveLength(TOTAL_TILES);
          for (const n of m.names) {
            expect(n.text.length, `door name text (${where})`).toBeGreaterThan(0);
            expect(n.height, `door name "${n.text}" visible (${where})`).toBeGreaterThan(0);
            expect(n.right, `door name "${n.text}" inside the screen (${where})`).toBeLessThanOrEqual(m.clientWidth);
          }
          const end = await page.evaluate(() => {
            window.scrollTo(0, document.documentElement.scrollHeight);
            const column = document.querySelector('.col-sliders');
            return {
              streetBottom: [...document.querySelectorAll('.block')].at(-1)?.getBoundingClientRect().bottom ?? Infinity,
              panelTop: column?.getBoundingClientRect().top ?? -Infinity,
            };
          });
          expect(end.streetBottom, `street bottom vs panel top, scrolled to the end (${where})`).toBeLessThanOrEqual(end.panelTop);
        }
      }
    }
  }
}

test('the doors view fits the screen', async ({ page }, testInfo) => {
  await checkDoorsFit(page, testInfo.project.name === 'desktop', 'system font');
});

// The promise that 1280x800 and 1366x768 show the whole street, in a font that measures
// the same on macOS and on CI's Linux.
test('desktop in Arial or Liberation Sans: 1280x800 and 1366x768 show the whole street', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'desktop sizes only');
  await useArialFont(page);
  await openDoors(page);
  await expectArialFont(page);
  await checkDoorsFit(page, true, 'Arial-width font');
});

// CI's Linux system font (DejaVu Sans) is about as wide as this one: with whole words under
// the doors, Ukrainian with a goal needs one more row of doors at 1280x800 and 1366x768.
test('desktop with a wide system font: the doors stay in their groups, and the page scrolls by one row of doors at most', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'desktop sizes only');
  await useWideFont(page);
  await openDoors(page);
  await expectWideFont(page);
  await checkDoorsFit(page, true, 'wide font');
});

// As for the floors view (e2e/a11y-layout.spec.ts): the layout must not depend on the
// machine's default font.
test('phones with a wide system font: the doors view fits too', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'phone sizes only');
  await useWideFont(page);
  await openDoors(page);
  await expectWideFont(page);
  await checkDoorsFit(page, false, 'wide font');
});

/** The street's top and the step line's box: what must not move while the names show. */
const stepBoxes = (page: Page) =>
  page.evaluate(() => {
    const box = (sel: string) => {
      const el = [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length > 0);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    };
    return { street: box('.street'), change: box('.door-change'), line: box('.door-step, .summary-goal') };
  });

test('after a move the step line names the doors that changed, without moving anything', async ({ page }) => {
  // Default grades (all 6), so no "grades from a link" notice goes away on the first move.
  await openDoors(page, '#l=nl');
  const before = await stepBoxes(page);
  const names = page.locator('.door-change').filter({ visible: true });
  await expect(names).toHaveCount(0);
  // Chemistry +1 opens the lab technician's door.
  await sliders(page).nth(2).focus();
  await page.keyboard.press('ArrowRight');
  await expect(names).toHaveText('Nu open: Laborant');
  await expect(page.locator('.count-delta')).toHaveText('+1 deur');
  const during = await stepBoxes(page);
  expect(during.street?.top, 'the street did not move').toBe(before.street?.top);
  // Laid over the step line's own box, never past it.
  const { change, line } = during;
  expect(change && line && change.top >= line.top - 0.5 && change.bottom <= line.bottom + 0.5, JSON.stringify(during)).toBe(true);
  expect(change && line && change.left >= line.left - 0.5 && change.right <= line.right + 0.5, JSON.stringify(during)).toBe(true);
  // Screen readers hear the settled state once, from the live region, not the names.
  await expect(names).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('[aria-live]').filter({ hasText: 'Nu open' })).toHaveCount(0);
  // Gone after a moment, and the step line's words are back.
  await expect(names).toHaveCount(0, { timeout: 4000 });
  await expect(page.locator('.door-step .line-words')).toHaveCSS('opacity', '1');
  expect((await stepBoxes(page)).street?.top).toBe(before.street?.top);

  // Doors that close again are named too.
  await sliders(page).nth(2).press('ArrowLeft');
  await sliders(page).nth(2).press('ArrowLeft');
  await expect(names).toHaveText(/^Weer dicht: /);
  await expect(names).toHaveClass(/is-shut/);
});

test('a preset that changes many doors names two and counts the rest, also with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [lang, re] of [
    ['en', /^Now open: [^,]+, [^,]+ and \d+ more$/],
    ['ua', /^Тепер відчинено: [^,]+, [^,]+ і ще \d+$/],
  ] as const) {
    await openDoors(page, `#s=6666666666&l=${lang}`);
    await applyPreset(page, 9);
    const names = page.locator('.door-change').filter({ visible: true });
    await expect(names).toHaveText(re);
    // One line, cut with an ellipsis where it is too long, never wrapped.
    expect(await names.evaluate((el) => [getComputedStyle(el).whiteSpace, getComputedStyle(el).textOverflow, getComputedStyle(el).animationName])).toEqual([
      'nowrap',
      'ellipsis',
      'none',
    ]);
  }
});

test('phones with a goal show the names over the goal line, and the goal button keeps its name', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'the goal line is a phone line');
  await openDoors(page, '#s=6666666666&g=dierenarts&l=nl');
  const goalLine = page.locator('.summary-goal');
  const name = await goalLine.getAttribute('aria-label') ?? (await goalLine.innerText());
  await sliders(page).nth(2).focus();
  await page.keyboard.press('ArrowRight');
  await expect(goalLine.locator('.door-change')).toHaveText('Nu open: Laborant');
  await expect(goalLine.locator('.door-change')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Doel: Dierenarts/ })).toBeVisible();
  expect(name).toMatch(/^Doel: Dierenarts/);
});
