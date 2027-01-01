import type { Page } from '@playwright/test';
import { expect, openCards, openPath, openSchool, test } from './fixtures';

// The page promises: no cookies, no storage, no network requests. The guard in
// fixtures.ts checks the requests, console and CSP; these tests check storage
// after every kind of interaction.
test('nothing is stored on the path page after using every control', async ({ page }) => {
  await openPath(page, '#s=5555555555&l=nl');
  await page.locator('.link-notice-close').click();
  for (const field of await page.locator('.pick-field').all()) await field.click();
  await page.locator('.pick-field').first().click();
  await page.locator('.job[data-id="chirurg"]').click();
  for (const button of await page.locator('.step-btn').all()) await button.click();
  await page.locator('.chip').first().click();
  await page.goBack();
  await page.locator('.back').click();
  await page.locator('.job[data-id="dierenarts"]').click();
  await page.locator('.help-btn').click();
  await expect(page.locator('.about-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  for (const code of ['NL', 'UA', 'EN']) await page.getByRole('button', { name: code, exact: true }).click();

  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#s=5555555555&g=dierenarts&l=en');
  await expectNothingStored(page);
});

test('nothing is stored on the page with all professions after using every control', async ({ page }) => {
  await openCards(page, '#s=5555555555&g=kok&l=nl');
  await page.locator('.link-notice-close').click();
  for (const field of await page.locator('.pick-field').all()) await field.click();
  await page.locator('.pick-field').first().click();
  const toggle = page.locator('.grades-toggle');
  if (await toggle.isVisible()) await toggle.click();
  for (const button of await page.locator('.step-btn').all()) await button.click();
  await page.locator('.step-btn').first().press('Enter');
  if (await toggle.isVisible()) await toggle.click();
  await page.locator('.help-btn').click();
  await expect(page.locator('.about-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  for (const code of ['NL', 'UA', 'EN']) await page.getByRole('button', { name: code, exact: true }).click();

  // The URL hash is the only state; wait for its debounced update.
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#s=4555555555&g=kok&l=en');
  await expectNothingStored(page);
});

/** Nothing in any browser store, seen from the page and from the browser. */
async function expectNothingStored(page: Page): Promise<void> {
  const state = await page.evaluate(async () => {
    const files: string[] = [];
    for await (const name of (await navigator.storage.getDirectory()).keys()) files.push(name);
    return {
      cookie: document.cookie,
      localStorage: localStorage.length,
      sessionStorage: sessionStorage.length,
      indexedDB: (await indexedDB.databases()).map((d) => d.name),
      serviceWorkers: (await navigator.serviceWorker.getRegistrations()).length,
      caches: await caches.keys(),
      originFileSystem: files,
    };
  });
  expect(state).toEqual({
    cookie: '',
    localStorage: 0,
    sessionStorage: 0,
    indexedDB: [],
    serviceWorkers: 0,
    caches: [],
    originFileSystem: [],
  });

  // The same, seen from the browser side.
  const stored = await page.context().storageState({ indexedDB: true });
  expect(stored.cookies).toEqual([]);
  expect(stored.origins).toEqual([]);
}

// The same promise on the school pages: every button and box on the way and in the view with
// all professions, the keyboard, Back, the dialog and the language switch, then nothing
// stored and only the page's own hash written.
for (const [name, end] of [['onderbouw', '#n=vwo&g=advocaat&a=1&l=en'], ['bovenbouw', '#n=vwo&x=wb.na.sk.bi&g=advocaat&a=1&l=en']] as const) {
  test(`nothing is stored on the ${name} page after using every control`, async ({ page }) => {
    await openSchool(page, name);
    for (const field of await page.locator('.pick-field').all()) await field.click();
    await page.locator('.pick-field').first().click();
    await page.locator('.job[data-id="chirurg"]').click();
    const chooseAll = async () => {
      for (const level of ['bbkb', 'gltl', 'havo', 'vwo']) {
        await page.locator(`[data-key="${level}"]`).click();
        for (const button of await page.locator('[role="radiogroup"]').nth(1).getByRole('radio').all()) await button.click();
      }
    };
    await chooseAll();
    await page.locator('[data-key="ng"]').focus();
    await page.keyboard.press('ArrowRight');
    await page.locator('[data-key="ng"]').click();
    if (name === 'bovenbouw') await page.locator('.extra-box').first().check();
    await page.locator('.rule summary').click();
    await page.goBack();
    await page.locator('.job[data-id="advocaat"]').click();
    await page.locator('.all-link').click();
    const toggle = page.locator('.grades-toggle');
    if (await toggle.isVisible()) await toggle.click();
    await chooseAll();
    const boxes = page.locator('.extra-box');
    await expect(boxes).toHaveCount(name === 'bovenbouw' ? 5 : 0);
    for (const box of await boxes.all()) await box.check();
    if (name === 'bovenbouw') {
      await boxes.first().focus();
      await page.keyboard.press('Space');
      await expect(boxes.first()).not.toBeChecked();
    }
    if (await toggle.isVisible()) await toggle.click();
    await page.locator('.help-btn').click();
    await expect(page.locator('.about-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    for (const code of ['NL', 'UA', 'EN']) await page.getByRole('button', { name: code, exact: true }).click();

    await expect.poll(() => page.evaluate(() => location.hash)).toBe(end);
    await expectNothingStored(page);
  });
}
