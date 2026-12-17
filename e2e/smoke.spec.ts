import type { BrowserContext, Page } from '@playwright/test';
import {
  TOTAL_TILES,
  applyPreset,
  expect,
  fromLinkNotice,
  hash,
  openApp,
  openTiles,
  preset,
  sliders,
  test,
} from './fixtures';

test('"all 3" opens exactly the five no-diploma jobs, "all 9" opens most', async ({ page }) => {
  await openApp(page);

  await applyPreset(page, 3);
  await expect(openTiles(page)).toHaveCount(5);
  await expect(page.locator('.floor-0 .tile.is-open')).toHaveCount(5);

  await applyPreset(page, 6);
  const atSix = await openTiles(page).count();

  await applyPreset(page, 9);
  await expect.poll(() => openTiles(page).count()).toBeGreaterThan(TOTAL_TILES / 2);
  expect(await openTiles(page).count()).toBeGreaterThanOrEqual(atSix);
});

test('the headline tells the truth: the first floors, and every door open', async ({ page }) => {
  await openApp(page, '#s=5555555555&l=en');
  await expect(page.locator('.headline')).toHaveText('The first floors are opening. Every point brings you closer to the next door.');
  await openApp(page, '#s=aaaaaaaaaa&l=nl');
  await expect(openTiles(page)).toHaveCount(TOTAL_TILES);
  await expect(page.locator('.headline')).toHaveText('Alles staat open. Tik op een beroep en kijk wat het is.');
  await openApp(page, '#s=aaaaaaaaaa&l=ua');
  await expect(page.locator('.headline')).toHaveText('Усе відкрито. Натисни на професію й подивись, що це за робота.');
});

// The last item of the goal line is slider points the average still lacks once the
// subject gaps are closed: they may go on any subject, so it does not say "average +9".
test('the goal line names what is missing in slider points only', async ({ page }) => {
  for (const [lang, words] of [['en', 'any subjects'], ['nl', 'vakken naar keuze'], ['ua', 'будь-які предмети']] as const) {
    await openApp(page, `#s=6666666666&g=arts&l=${lang}`);
    const line = page.locator('.goal-banner-text, .summary-goal').filter({ visible: true });
    await expect(line).toHaveText(new RegExp(`: (.+ \\+\\d+, )*${words} \\+\\d+$`));
  }
});

test('the building shows no pay on its tiles; the card keeps it', async ({ page }) => {
  // No salary ranking on the building: the demo pay scale is only on the card.
  await openApp(page, '#l=nl');
  await expect(page.locator('.tile')).toHaveCount(TOTAL_TILES);
  expect(await page.locator('.building').evaluate((el) => (el.textContent ?? '').includes('€'))).toBe(false);
  await page.locator('.tile[data-id="arts"]').click();
  await expect(page.getByRole('dialog')).toContainText('€');
});

test('the URL hash survives a reload', async ({ page }) => {
  await openApp(page);
  const all = sliders(page);
  await all.nth(0).focus();
  await page.keyboard.press('End');
  await all.nth(2).focus();
  await page.keyboard.press('Home');

  await page.locator('.tile').nth(20).click();
  await page.getByRole('dialog').locator('.goal-btn').click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'UA', exact: true }).click();

  await expect.poll(() => hash(page)).toMatch(/^#s=a616666666&g=[a-z-]+&l=ua$/);
  const before = await hash(page);
  const banner = await page.locator('.goal-banner').textContent();

  await page.reload();
  await expect(page.locator('.tile')).toHaveCount(TOTAL_TILES);
  expect(await hash(page)).toBe(before);
  await expect(all.nth(0)).toHaveValue('10');
  await expect(all.nth(1)).toHaveValue('6');
  await expect(all.nth(2)).toHaveValue('1');
  await expect(page.getByRole('button', { name: 'UA', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
  await expect(page.locator('.goal-banner')).toHaveText(banner ?? '');
});

test('a shared link restores sliders, goal and language', async ({ page }) => {
  await openApp(page, '#s=9999999999&g=kapper&l=nl');
  await expect(sliders(page).nth(4)).toHaveValue('9');
  await expect(page.getByRole('button', { name: 'NL', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.tile.is-goal')).toHaveCount(1);
});

test('a link opened without a language choice never gets l= written', async ({ page }) => {
  await openApp(page, '#s=5555555555');
  await sliders(page).first().focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => hash(page)).toBe('#s=6555555555');

  await applyPreset(page, 9);
  await page.locator('.tile').nth(20).click();
  await page.getByRole('dialog').locator('.goal-btn').click();
  await page.keyboard.press('Escape');
  await expect.poll(() => hash(page)).toMatch(/^#s=9{10}&g=[a-z-]+$/);

  // Positive control: an explicit choice is written.
  await page.getByRole('button', { name: 'NL', exact: true }).click();
  await expect.poll(() => hash(page)).toMatch(/^#s=9{10}&g=[a-z-]+&l=nl$/);
});

test.describe('the "grades came from a link" notice', () => {
  test('appears for a fresh link with sliders and goes away after a slider move', async ({ page }) => {
    await openApp(page, '#s=8876677665&g=arts');
    await expect(fromLinkNotice(page)).toHaveCount(1);
    await sliders(page).nth(3).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('.from-link')).toHaveCount(0);
  });

  test('does not appear after a reload', async ({ page }) => {
    await openApp(page, '#s=8876677665');
    await expect(fromLinkNotice(page)).toHaveCount(1);
    await page.reload();
    await expect(page.locator('.tile')).toHaveCount(TOTAL_TILES);
    await expect(page.locator('.from-link')).toHaveCount(0);
  });

  test('does not appear without sliders in the link', async ({ page }) => {
    await openApp(page, '#g=kapper&l=en');
    await expect(page.locator('.tile.is-goal')).toHaveCount(1);
    await expect(page.locator('.from-link')).toHaveCount(0);
  });

  test('dismissing it moves focus to the first preset button', async ({ page }) => {
    await openApp(page, '#s=8876677665');
    await fromLinkNotice(page).locator('.from-link-close').click();
    await expect(page.locator('.from-link')).toHaveCount(0);
    await expect(preset(page, 3)).toBeFocused();
  });
});

test('a card opens from a tile and closes with Escape', async ({ page }) => {
  await openApp(page);
  const tile = page.locator('.tile').first();
  await tile.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { level: 2 })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(tile).toBeFocused();
});

for (const [where, selector] of [
  ['the header', '.help-btn'],
  ['the footer', '.link-btn'],
] as const) {
  test(`"How it works" opens from ${where}, has a heading and closes with Escape`, async ({ page }) => {
    await openApp(page);
    const opener = page.locator(selector);
    await opener.click();
    const dialog = page.locator('.about-dialog');
    await expect(dialog).toBeVisible();
    const heading = dialog.getByRole('heading', { level: 2 });
    await expect(heading).toHaveText(/\S/);
    await expect(dialog).toHaveAccessibleName((await heading.textContent()) ?? '');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });
}

// Safari does not focus a button that is clicked or tapped: when the dialog opens, the
// focused element is still <body>. Chromium does the same when mousedown is cancelled, so
// a real click here runs the whole pointer and mouse sequence and only leaves focus where it was.
async function clicksDoNotFocus(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { bodyFocusedAtClick?: boolean };
    document.addEventListener('mousedown', (ev) => ev.preventDefault(), true);
    document.addEventListener('click', () => (w.bodyFocusedAtClick ??= document.activeElement === document.body), true);
  });
}

/** The stand-in holds: nothing had focus when the first click opened the dialog. */
async function expectFirstClickUnfocused(page: Page): Promise<void> {
  expect(await page.evaluate(() => (window as unknown as { bodyFocusedAtClick?: boolean }).bodyFocusedAtClick)).toBe(true);
}

const GOAL_OPENER = '.goal-banner-text:visible, .summary-goal:visible';

for (const [what, hash, selector] of [
  ['a tile', '', '.tile >> nth=0'],
  ['the goal', '#g=kapper&l=en', GOAL_OPENER],
  ['"How it works" in the header', '', '.help-btn'],
  ['"How it works" in the footer', '', '.link-btn'],
] as const) {
  test(`focus goes back to ${what} also when the click did not focus it`, async ({ page }) => {
    await openApp(page, hash);
    await clicksDoNotFocus(page);
    const opener = page.locator(selector);
    await opener.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expectFirstClickUnfocused(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });
}

test('focus goes to the tile when the goal that opened the card is removed, also when the click did not focus it', async ({
  page,
}) => {
  await openApp(page, '#g=kapper&l=en');
  await clicksDoNotFocus(page);
  await page.locator(GOAL_OPENER).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expectFirstClickUnfocused(page);
  await dialog.locator('.goal-btn').click();
  await expect(page.locator('.goal-banner-text, .summary-goal')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('.tile[data-id="kapper"]')).toBeFocused();
});

/**
 * Fingers on the page through the browser's own touch input (CDP), so the browser decides,
 * as on a phone, whether a touch is a scroll, a zoom or a drag of a slider. Each touch
 * event lists every finger that is down at that moment.
 */
async function fingers(page: Page, context: BrowserContext) {
  const cdp = await context.newCDPSession(page);
  type Point = { id: number; x: number; y: number };
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p) => ({ ...p, radiusX: 1, radiusY: 1 })) });
  /** A point on a slider's track, `at` of the way from its left end. */
  const onSlider = async (index: number, at: number) => {
    const box = await sliders(page).nth(index).boundingBox();
    if (!box) throw new Error('slider has no box');
    return { x: box.x + box.width * at, y: box.y + box.height / 2 };
  };
  /** One finger lands on a slider, moves `steps` times by `step`, and lifts. */
  const swipe = async (index: number, at: number, step: readonly [number, number], steps = 12) => {
    let { x, y } = await onSlider(index, at);
    await send('touchStart', [{ id: 1, x, y }]);
    for (let i = 0; i < steps; i++) {
      x += step[0];
      y += step[1];
      await page.waitForTimeout(16);
      await send('touchMove', [{ id: 1, x, y }]);
    }
    await send('touchEnd', []);
  };
  return { send, onSlider, swipe };
}

// A finger that lands on a slider's track sets the grade at once (Chromium). When the
// touch then turns out to be a swipe up or down the panel, the grade must go back.
test('a vertical swipe that starts on a slider scrolls the panel and changes no grade', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'touch on a phone');
  const { swipe } = await fingers(page, context);
  const scrollTop = () => page.locator('.col-sliders').evaluate((el) => el.scrollTop);

  for (const path of ['/#l=nl', '/deuren.html#l=nl']) {
    await page.goto('about:blank');
    await page.goto(path);
    await expect(page.locator('.tile, .door')).toHaveCount(TOTAL_TILES);
    await expect(page.locator('.drag-hint')).toHaveCount(1);
    // Up the panel, from a point on the track far from the thumb (grade 2 or so).
    await swipe(1, 0.2, [0, -12]);
    await expect.poll(scrollTop, `${path}: the panel scrolled`).toBeGreaterThan(50);
    await expect(sliders(page).nth(1)).toHaveValue('6');
    // Nothing counts as a move: the hint stays, the address keeps the same grades.
    await expect(page.locator('.drag-hint')).toHaveCount(1);
    await page.waitForTimeout(500);
    expect(await hash(page), path).toContain('s=6666666666');
    // And back down.
    await swipe(4, 0.2, [0, 12]);
    await expect(sliders(page).nth(4)).toHaveValue('6');

    // A sideways drag, a tap on the track and the keyboard still set grades.
    await page.locator('.col-sliders').evaluate((el) => el.scrollTo(0, 0));
    await swipe(1, 0.5, [10, 0]);
    await expect(sliders(page).nth(1)).toHaveValue('9');
    await swipe(2, 0.9, [0, 0], 0);
    await expect(sliders(page).nth(2)).toHaveValue('9');
    await sliders(page).nth(3).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(sliders(page).nth(3)).toHaveValue('5');
  }
});

// Two fingers on the sliders at once are a pinch or a resting finger, never a grade:
// every grade they touched goes back. (Chromium does not zoom on a pinch that starts on a
// range input, whatever its touch-action, so the zoom itself is not checked here.)
test('two fingers on the sliders change no grade: a pinch, or a second finger that swipes', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'touch on a phone');
  const { send, onSlider, swipe } = await fingers(page, context);
  for (const path of ['/#l=nl', '/deuren.html#l=nl']) {
    await page.goto('about:blank');
    await page.goto(path);
    await expect(page.locator('.tile, .door')).toHaveCount(TOTAL_TILES);
    const grades = async (what: string) => {
      for (let i = 0; i < 10; i++) await expect(sliders(page).nth(i), `${path}, ${what}: slider ${i + 1}`).toHaveValue('6');
    };

    // A pinch: both fingers on slider 2, spreading apart.
    const a = await onSlider(1, 0.3);
    const b = await onSlider(1, 0.5);
    await send('touchStart', [{ id: 1, ...a }]);
    await send('touchStart', [{ id: 1, ...a }, { id: 2, ...b }]);
    for (let i = 1; i <= 12; i++) {
      await page.waitForTimeout(16);
      await send('touchMove', [
        { id: 1, x: a.x - 6 * i, y: a.y - 6 * i },
        { id: 2, x: b.x + 6 * i, y: b.y + 6 * i },
      ]);
    }
    await send('touchEnd', []);
    await grades('after a pinch');
    await expect(page.locator('.drag-hint')).toHaveCount(1);

    // Finger 1 drags slider 1 sideways; finger 2 lands on slider 2 and swipes up.
    const c = await onSlider(0, 0.5);
    const d = await onSlider(1, 0.2);
    await send('touchStart', [{ id: 1, ...c }]);
    for (let i = 1; i <= 4; i++) {
      await page.waitForTimeout(16);
      await send('touchMove', [{ id: 1, x: c.x + 10 * i, y: c.y }]);
    }
    const c2 = { x: c.x + 40, y: c.y };
    await send('touchStart', [{ id: 1, ...c2 }, { id: 2, ...d }]);
    for (let i = 1; i <= 12; i++) {
      await page.waitForTimeout(16);
      await send('touchMove', [{ id: 1, ...c2 }, { id: 2, x: d.x, y: d.y - 12 * i }]);
    }
    await send('touchEnd', []);
    await grades('after a second finger');

    // One finger still sets a grade afterwards.
    await page.locator('.col-sliders').evaluate((el) => el.scrollTo(0, 0));
    await swipe(1, 0.9, [0, 0], 0);
    await expect(sliders(page).nth(1)).toHaveValue('9');
  }
});

// A swipe up the panel that starts on a slider while a preset is still moving the sliders:
// the slider's own grade goes back, and the preset still brings every slider to its grade.
test('a swipe that starts on a slider during a preset lets the preset finish', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'touch on a phone');
  const { swipe } = await fingers(page, context);
  for (const path of ['/#s=1111111111&l=nl', '/deuren.html#s=1111111111&l=nl']) {
    await page.goto('about:blank');
    await page.goto(path);
    await expect(page.locator('.tile, .door')).toHaveCount(TOTAL_TILES);
    await preset(page, 9).click();
    await page.waitForTimeout(200);
    await expect(sliders(page).nth(0), `${path}: the preset is still moving`).not.toHaveValue('9');
    await swipe(0, 0.2, [0, -12]);
    for (let i = 0; i < 10; i++) await expect(sliders(page).nth(i), `${path}: slider ${i + 1}`).toHaveValue('9');
    await page.waitForTimeout(500);
    expect(await hash(page), path).toContain('s=9999999999');
  }
});
