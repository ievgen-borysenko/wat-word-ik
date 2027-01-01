import type { Page } from '@playwright/test';
import { TOTAL_JOBS, expect, hash, navLink, openCards, openPath, openSchool, seriousA11yIssues, test } from './fixtures';

// The switcher at the top of all four pages: by age, then "Mijn beroep" and "Alle
// beroepen", which on a school page are two views of the page itself. The state in the address goes along where the other page reads the
// same keys; the way between the two pages for groep 6-8 is tested in cards.spec.ts.

const items = (page: Page) => page.locator('.nav-item');
const current = (page: Page) => page.locator('.nav-item[aria-current]');

test('every page has the switcher, and shows where the child is', async ({ page }) => {
  const all = ['Groep 6-8', 'Klas 1-3', 'Bovenbouw', 'Mijn beroep', 'Alle beroepen'];
  for (const [path, texts, here] of [
    ['/', all, ['Groep 6-8', 'Mijn beroep']],
    ['/#g=kok', all, ['Groep 6-8', 'Mijn beroep']],
    ['/deuren.html', all, ['Groep 6-8', 'Alle beroepen']],
    ['/onderbouw.html', all, ['Klas 1-3', 'Mijn beroep']],
    ['/onderbouw.html#g=kok&a=1', all, ['Klas 1-3', 'Alle beroepen']],
    ['/bovenbouw.html#g=kok', all, ['Bovenbouw', 'Mijn beroep']],
    ['/bovenbouw.html#a=1', all, ['Bovenbouw', 'Alle beroepen']],
  ] as const) {
    await page.goto('about:blank');
    await page.goto(`${path}${path.includes('#') ? '&' : '#'}l=nl`);
    await expect(items(page), path).toHaveText([...texts]);
    await expect(current(page), path).toHaveText([...here]);
    await expect(page.getByRole('navigation', { name: 'Kies je groep of klas' }), path).toBeVisible();
    // Above the page's own content.
    const edges = await page.evaluate(() => ['.page-nav', 'main'].map((sel) => document.querySelector(sel)!.getBoundingClientRect()).map((b) => [b.top, b.bottom]));
    expect(edges[0]![1], path).toBeLessThanOrEqual(edges[1]![0]!);
  }
});

test('between groep 6-8 and the school pages the profession and a chosen language go along, both ways', async ({ page }) => {
  // No chosen language: only the profession, not the grades.
  await openPath(page, '#s=7777777777&g=kok');
  await expect(navLink(page, 'onderbouw')).toHaveAttribute('href', 'onderbouw.html#g=kok');
  await expect(navLink(page, 'bovenbouw')).toHaveAttribute('href', 'bovenbouw.html#g=kok');
  await openCards(page, '#s=7777777777&l=ua');
  await expect(navLink(page, 'bovenbouw')).toHaveAttribute('href', 'bovenbouw.html#l=ua');
  await openCards(page, '#s=7777777777&g=kok&l=ua');
  await navLink(page, 'onderbouw').click();
  await expect(page).toHaveTitle('Wat word ik? - 1-3 клас середньої школи');
  expect(new URL(page.url()).pathname).toBe('/onderbouw.html');
  await expect(page.locator('main.path h2')).toHaveText('Кухар');
  await expect.poll(() => hash(page)).toBe('#n=havo&g=kok&l=ua');

  // And back, with a level and a profile that mean nothing there.
  await openSchool(page, 'bovenbouw', '#n=vwo&p=ng&x=na&g=arts&a=1&l=nl');
  await expect(navLink(page, 'index')).toHaveAttribute('href', './#g=arts&l=nl');
  await navLink(page, 'index').click();
  await expect(page.locator('main.path h2')).toHaveText('Arts');
  expect(new URL(page.url()).pathname).toBe('/');
  await expect(page.locator('.link-notice')).toHaveCount(0);
  await expect.poll(() => hash(page)).toBe('#s=6666666666&g=arts&l=nl');
});

test('between the two school pages the level, the profile, the profession and the view go along', async ({ page }) => {
  await openSchool(page, 'onderbouw', '#n=vwo&p=ng&g=arts&l=en');
  await expect(navLink(page, 'bovenbouw')).toHaveAttribute('href', 'bovenbouw.html#n=vwo&p=ng&g=arts&l=en');
  await navLink(page, 'bovenbouw').click();
  await expect(page).toHaveTitle('Wat word ik? - Secondary, upper years');
  await expect(page.locator('main.path h2')).toHaveText('Doctor');
  await expect(page.locator('.path-choices')).toHaveText('vwo · N&G');
  await expect.poll(() => hash(page)).toBe('#n=vwo&p=ng&g=arts&l=en');

  // The exam subjects are the bovenbouw page's own: they stay behind.
  await page.locator('.extra-box').first().check();
  await expect.poll(() => hash(page)).toBe('#n=vwo&p=ng&x=na&g=arts&l=en');
  await page.locator('.nav-views .nav-item').nth(1).click();
  await expect(navLink(page, 'onderbouw')).toHaveAttribute('href', 'onderbouw.html#n=vwo&p=ng&g=arts&a=1&l=en');
  await navLink(page, 'onderbouw').click();
  await expect(page).toHaveTitle('Wat word ik? - Secondary years 1-3');
  await expect(page.locator('.prof')).toHaveCount(TOTAL_JOBS);
  await expect.poll(() => hash(page)).toBe('#n=vwo&p=ng&g=arts&a=1&l=en');
});

test('the switcher works with the keyboard and has no serious accessibility issues on any page', async ({ page }) => {
  for (const path of ['/', '/deuren.html', '/onderbouw.html', '/bovenbouw.html']) {
    await page.goto(`${path}#l=nl`);
    await expect(items(page).first()).toBeVisible();
    expect(await seriousA11yIssues(page), path).toEqual([]);
  }
  await openPath(page, '#s=7777777777&g=kok&l=nl&v=1');
  await navLink(page, 'deuren').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.prof-mine')).toHaveCount(1);
});
