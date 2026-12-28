import type { Page } from '@playwright/test';
import { TOTAL_JOBS, expect, hash, openCards, test } from './fixtures';

// Behaviour that the pages share: the address, the "grades came from a link" notice, "How
// it works" and the focus after a dialog. The path page has its own file, path.spec.ts,
// and so has the page with all professions, cards.spec.ts.

/** − (0) or + (1) of a subject on the page with all professions; opens "Mijn cijfers" on a phone. */
async function press(page: Page, subject: string, which: 0 | 1): Promise<void> {
  if (await page.locator('.grades-body').isHidden()) await page.locator('.grades-toggle').click();
  await page.locator(`.grades-list [data-subject="${subject}"] .step-btn`).nth(which).click();
}

const grades = (page: Page) => page.locator('.grades-list .grade');

test('the URL hash survives a reload', async ({ page }) => {
  await openCards(page, '#g=kok');
  await press(page, 'wiskunde', 1);
  await press(page, 'scheikunde', 0);
  await page.getByRole('button', { name: 'UA', exact: true }).click();
  await expect.poll(() => hash(page)).toBe('#s=7656666666&g=kok&l=ua');

  await page.reload();
  await expect(page.locator('.prof')).toHaveCount(TOTAL_JOBS);
  expect(await hash(page)).toBe('#s=7656666666&g=kok&l=ua');
  await expect(grades(page)).toHaveText([...'7656666666']);
  await expect(page.getByRole('button', { name: 'UA', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
  await expect(page.locator('.prof-mine')).toHaveCount(1);
});

test('a link opened without a language choice never gets l= written', async ({ page }) => {
  await openCards(page, '#s=5555555555');
  await press(page, 'wiskunde', 1);
  await expect.poll(() => hash(page)).toBe('#s=6555555555');

  // Positive control: an explicit choice is written.
  await page.getByRole('button', { name: 'NL', exact: true }).click();
  await expect.poll(() => hash(page)).toBe('#s=6555555555&l=nl');
});

test.describe('the "grades came from a link" notice', () => {
  test('appears for a fresh link with grades and stays until it is closed', async ({ page }) => {
    await openCards(page, '#s=8876677665&g=arts');
    const notice = page.locator('.link-notice');
    await expect(notice).toHaveCount(1);
    // Nothing moves under a finger: the first press leaves it where it is.
    await press(page, 'biologie', 0);
    await expect(notice).toHaveCount(1);
    await notice.getByRole('button').click();
    await expect(notice).toHaveCount(0);
    await expect(page.locator('#screen-title')).toBeFocused();
  });

  test('does not appear after a reload', async ({ page }) => {
    await openCards(page, '#s=8876677665');
    await expect(page.locator('.link-notice')).toHaveCount(1);
    await page.reload();
    await expect(page.locator('.prof')).toHaveCount(TOTAL_JOBS);
    await expect(page.locator('.link-notice')).toHaveCount(0);
  });

  test('does not appear without grades in the link', async ({ page }) => {
    await openCards(page, '#g=kapper&l=en');
    await expect(page.locator('.prof-mine')).toHaveCount(1);
    await expect(page.locator('.link-notice')).toHaveCount(0);
  });
});

for (const [where, selector] of [
  ['the header', '.help-btn'],
  ['the footer', '.link-btn'],
] as const) {
  test(`"How it works" opens from ${where}, has a heading and closes with Escape`, async ({ page }) => {
    await openCards(page);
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

for (const [what, path, selector] of [
  ['"How it works" on a school page', '/onderbouw.html', '.help-btn'],
  ['"How it works" in the header', '/deuren.html', '.help-btn'],
  ['"How it works" in the footer', '/deuren.html', '.link-btn'],
] as const) {
  test(`focus goes back to ${what} also when the click did not focus it`, async ({ page }) => {
    await page.goto(path);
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
