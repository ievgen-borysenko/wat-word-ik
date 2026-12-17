import type { Page } from '@playwright/test';
import { cutSummaryLine, expect, expectWideFont, fromLinkNotice, openApp, seriousA11yIssues, test, useWideFont } from './fixtures';

const LANGS = ['nl', 'en', 'ua'] as const;

/** Page states that change the height of the layout. */
const STATES = (lang: string) =>
  [
    ['default', `#s=6666666666&l=${lang}`],
    ['with a goal', `#s=3333333333&g=kapper&l=${lang}`],
    ['from a link with a goal', `#s=8876677665&g=arts&l=${lang}`],
    // The longest headline and goal line.
    ['low grades', `#s=1111111111&l=${lang}`],
    ['a goal far away', `#s=4444444444&g=arts&l=${lang}`],
  ] as const;

async function measure(page: Page) {
  return page.evaluate(() => {
    const el = document.documentElement;
    const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect() ?? null;
    const column = document.querySelector('.col-sliders');
    return {
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      columnOverflow: column ? column.scrollHeight - column.clientHeight : null,
      floor0Bottom: box('.floor-0')?.bottom ?? null,
      panelTop: box('.col-sliders')?.top ?? null,
    };
  });
}

for (const lang of LANGS) {
  test(`no serious or critical accessibility issues: main view, card, "How it works" (${lang})`, async ({ page }) => {
    await openApp(page, `#s=6666666666&l=${lang}`);
    expect(await seriousA11yIssues(page), 'main view').toEqual([]);

    await page.locator('.tile').first().click();
    await expect(page.locator('.card-dialog')).toBeVisible();
    expect(await seriousA11yIssues(page), 'open card').toEqual([]);
    await page.keyboard.press('Escape');

    await page.locator('.help-btn').click();
    await expect(page.locator('.about-dialog')).toBeVisible();
    expect(await seriousA11yIssues(page), '"How it works" dialog').toEqual([]);
  });

  test(`no serious or critical accessibility issues with the link notice (${lang})`, async ({ page }) => {
    await openApp(page, `#s=8876677665&g=arts&l=${lang}`);
    await expect(fromLinkNotice(page)).toHaveCount(1);
    expect(await seriousA11yIssues(page)).toEqual([]);
  });

  // Desktop (1280x800 and 1366x768): neither the page nor the slider column scrolls.
  // Phones: the page scrolls down, never sideways (checked at more sizes below).
  test(`the page fits the viewport (${lang})`, async ({ page }, testInfo) => {
    const desktop = testInfo.project.name === 'desktop';
    const sizes = desktop ? [{ width: 1280, height: 800 }, { width: 1366, height: 768 }] : [page.viewportSize()];
    for (const size of sizes) {
      if (size) await page.setViewportSize(size);
      for (const [state, link] of STATES(lang)) {
        await openApp(page, link);
        const m = await measure(page);
        const where = `${size?.width}x${size?.height}, ${state}`;
        expect(m.scrollWidth, `horizontal scroll (${where})`).toBeLessThanOrEqual(m.clientWidth);
        if (desktop) {
          expect(m.scrollHeight, `page scroll (${where})`).toBeLessThanOrEqual(m.clientHeight);
          expect(m.columnOverflow, `slider column scroll (${where})`).toBeLessThanOrEqual(0);
        }
      }
    }
  });
}

// Phones: the slider panel is fixed at the bottom; the whole building, down to the
// ground floor, must stay above it, or a child dragging a slider cannot see the
// floors change. This regressed once. Nothing may scroll sideways either. From 700 px
// high the headline or the goal line shows whole (360x740 is a common Android size).
const PHONES = [
  { width: 390, height: 844 },
  { width: 375, height: 812 },
  { width: 360, height: 740 },
  { width: 320, height: 700 },
  { width: 375, height: 667 },
  { width: 360, height: 640 },
  { width: 320, height: 568 },
];

async function checkPhones(page: Page, font: string) {
  for (const size of PHONES) {
    await page.setViewportSize(size);
    for (const lang of LANGS) {
      for (const [state, link] of STATES(lang)) {
        await openApp(page, link);
        const m = await measure(page);
        const where = `${size.width}x${size.height}, ${lang}, ${state}, ${font}`;
        expect(m.floor0Bottom, `ground floor (${where})`).not.toBeNull();
        expect(m.panelTop, `slider panel (${where})`).not.toBeNull();
        expect(m.floor0Bottom ?? Infinity, `ground floor bottom vs panel top (${where})`).toBeLessThanOrEqual(
          m.panelTop ?? -Infinity,
        );
        expect(m.scrollWidth, `horizontal scroll (${where})`).toBeLessThanOrEqual(m.clientWidth);
        if (size.height >= 700) expect(await cutSummaryLine(page), `headline or goal line cut (${where})`).toBeNull();
      }
    }
  }
}

test('phones: the ground floor stays above the slider panel', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'phone sizes only');
  await checkPhones(page, 'system font');
});

// The layout must not depend on the machine's default font (see useWideFont).
test('phones with a wide system font: the same rules hold', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'phone sizes only');
  await useWideFont(page);
  await openApp(page);
  await expectWideFont(page);
  await checkPhones(page, 'wide font');
});

// Phones: the small header and floor buttons answer a finger in a larger area than they
// show, the footer links are finger-sized, and no larger area takes a tap from a tile, a
// door, a slider, a preset or another button (checked with elementFromPoint).
test('phones: larger touch areas that take nothing from their neighbours', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'phone sizes only');
  for (const size of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(size);
    for (const path of ['/#l=nl', '/#s=6666666666&g=dierenarts&l=ua', '/deuren.html#l=ua', '/onderbouw.html#n=havo&l=nl', '/bovenbouw.html#n=vwo&l=en']) {
      await page.goto('about:blank');
      await page.goto(path);
      await expect(page.locator('.tile, .door')).toHaveCount(36);
      const m = await page.evaluate(() => {
        const panel = document.querySelector('.col-sliders');
        const panelTop = panel && getComputedStyle(panel).position === 'fixed' ? panel.getBoundingClientRect().top : innerHeight;
        const owns = (el: Element, x: number, y: number) => {
          const hit = document.elementFromPoint(x, y);
          return hit !== null && (hit === el || el.contains(hit));
        };
        const name = (el: Element) => `${el.className || el.tagName} "${(el.textContent ?? '').trim().slice(0, 20)}"`;
        const stolen: string[] = [];
        const targets = '.tile, .door, .preset-btn, .slider-list input, .footer-links a, .footer-links .link-btn, [role="radio"], .choice-row button, .lang-btn, .help-btn, .floor-info-btn';
        for (const el of document.querySelectorAll(targets)) {
          for (const b of el.getClientRects()) {
            if (b.width === 0 || b.top < 0 || b.bottom > panelTop || b.left < 0 || b.right > innerWidth) continue;
            const cx = b.left + b.width / 2;
            const cy = b.top + b.height / 2;
            for (const [x, y] of [[cx, cy], [b.left + 4, cy], [b.right - 4, cy], [cx, b.top + 4], [cx, b.bottom - 4]] as const) {
              if (!owns(el, x, y)) stolen.push(`${name(el)} at ${Math.round(x)},${Math.round(y)}: ${name(document.elementFromPoint(x, y) ?? document.body)}`);
            }
          }
        }
        const missed: string[] = [];
        for (const el of document.querySelectorAll('.lang-btn, .help-btn')) {
          const b = el.getBoundingClientRect();
          for (const y of [b.top - 8, b.bottom + 8]) if (y >= 0 && !owns(el, b.left + b.width / 2, y)) missed.push(`${name(el)} at y ${Math.round(y)}`);
        }
        for (const el of document.querySelectorAll('.floor-info-btn')) {
          const b = el.getBoundingClientRect();
          if (b.bottom <= panelTop && !owns(el, b.right + 10, b.top + b.height / 2)) missed.push(`${name(el)} 10px to the right`);
        }
        const links = [...document.querySelectorAll('.footer-links a, .footer-links .link-btn')].map((e) => e.getBoundingClientRect().height);
        // The page links come before the privacy note.
        const linksEl = document.querySelector('.footer-links');
        const privacyEl = document.querySelector('.footer-privacy');
        const linksFirst =
          linksEl !== null && privacyEl !== null && (linksEl.compareDocumentPosition(privacyEl) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
        return { stolen, missed, links, linksFirst };
      });
      const where = `${size.width}x${size.height} ${path}`;
      expect(m.stolen, `taps that land on another element (${where})`).toEqual([]);
      expect(m.missed, `larger touch areas (${where})`).toEqual([]);
      expect(m.links.length, `footer links (${where})`).toBe(4);
      for (const h of m.links) expect(h, `footer link height (${where})`).toBeGreaterThanOrEqual(36);
      expect(m.linksFirst, `footer links before the privacy note (${where})`).toBe(true);
    }
  }
});
