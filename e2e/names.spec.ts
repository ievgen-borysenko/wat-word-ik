import type { Page } from '@playwright/test';
import { TOTAL_JOBS, expect, expectWideFont, test, useWideFont } from './fixtures';

/*
 * The name on a card or under a door breaks only between words, after a hyphen in the
 * name, or at a break point of nameBreaks.ts (an empty .shy span, which draws the hyphen). Never
 * anywhere else inside a word, with or without a hyphen: "Pharmacis|t" is the defect.
 * And no name under a door is cut by the line clamp. Checked in a wide system font, the honest case
 * (Verdana on macOS, DejaVu Sans on Linux CI): a layout that keeps whole words in it
 * keeps them in the narrower usual fonts too. The browser's own hyphenation is off
 * (hyphens: manual), so the result does not depend on the system's dictionaries.
 */

/** The page, a state of it, and where its names are. */
const PAGES = [
  ['index', 's=6666666666', '.job-name'],
  ['deuren', 's=6666666666', '.prof-name'],
  ['onderbouw', 'n=havo&p=nt', '.door-name'],
  ['bovenbouw', 'n=vwo&p=nt', '.door-name'],
] as const;
const WIDTHS = [320, 360, 390, 768, 900, 1024, 1100, 1280, 1366, 1440, 1920];

/** Every place where a name changes line between two letters inside one run of text, and every clamped name. */
const nameBreaks = (page: Page, selector: string) =>
  page.evaluate((names) => {
    const inWord: string[] = [];
    const cut: string[] = [];
    for (const name of document.querySelectorAll(names)) {
      const lines = new Set<number>();
      const walker = document.createTreeWalker(name, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        let prev: number | null = null;
        for (let i = 0; i < node.data.length; i++) {
          const range = document.createRange();
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const rects = range.getClientRects();
          // The last box is the letter's own line (a letter right after a break may report two).
          const box = rects[rects.length - 1];
          if (!box) continue;
          const top = Math.round(box.top);
          lines.add(top);
          if (prev !== null && top > prev + 4 && /\p{L}/u.test(node.data[i] ?? '') && /\p{L}/u.test(node.data[i - 1] ?? '')) {
            inWord.push(`${node.data.slice(0, i)}|${node.data.slice(i)}`);
          }
          prev = top;
        }
      }
      const clamp = Number(getComputedStyle(name).webkitLineClamp) || Infinity;
      if (lines.size > clamp) cut.push(`${name.textContent ?? ''} (${lines.size} lines, clamp ${clamp})`);
    }
    return { count: document.querySelectorAll(names).length, inWord, cut };
  }, selector);

for (const [file, state, names] of PAGES) {
  test(`${file}: names break only between words or at their break points, and none is cut`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'sets its own sizes');
    test.setTimeout(120_000);
    await useWideFont(page);
    const problems: string[] = [];
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      for (const lang of ['nl', 'en', 'ua']) {
        await page.goto('about:blank');
        await page.goto(`/${file}.html#${state}&l=${lang}`);
        await expect(page.locator(names)).toHaveCount(TOTAL_JOBS);
        if (width === WIDTHS[0] && lang === 'nl') await expectWideFont(page);
        const m = await nameBreaks(page, names);
        expect(m.count).toBe(TOTAL_JOBS);
        for (const b of m.inWord) problems.push(`${width} ${lang}: broken inside a word: ${b}`);
        for (const c of m.cut) problems.push(`${width} ${lang}: cut by the clamp: ${c}`);
      }
    }
    expect(problems).toEqual([]);
  });
}

test('in the page font at 1280x800 too, and the break points never reach the text or the names', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one desktop size');
  for (const [file, state, names] of PAGES) {
    for (const lang of ['nl', 'en', 'ua']) {
      await page.goto('about:blank');
      await page.goto(`/${file}.html#${state}&l=${lang}`);
      await expect(page.locator(names)).toHaveCount(TOTAL_JOBS);
      const m = await nameBreaks(page, names);
      expect(m.inWord, `${file} ${lang}`).toEqual([]);
      expect(m.cut, `${file} ${lang}`).toEqual([]);
      // The hyphen is drawn by CSS: no soft hyphen in the page's text or in any accessible name.
      const leaks = await page.evaluate(
        (selector) =>
          [...document.querySelectorAll(selector)]
            .map((n) => n.closest('a, button') ?? n)
            .filter((d) => (d.textContent ?? '').includes('\u00AD') || (d.getAttribute('aria-label') ?? '').includes('\u00AD')).length,
        names,
      );
      expect(leaks, `${file} ${lang}`).toBe(0);
    }
  }
  // A long word breaks at its break point, with a visible hyphen drawn there.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('about:blank');
  await page.goto('/onderbouw.html#l=nl');
  const name = page.locator('.door[data-id="verpleegkundige"] .door-name');
  await expect(name).toHaveText('Verpleegkundige');
  expect(await name.locator('.shy').evaluate((el) => getComputedStyle(el, '::before').content)).toBe('"\u00AD"');
  await expect(page.getByRole('button', { name: /^Verpleegkundige: / })).toBeVisible();
});
