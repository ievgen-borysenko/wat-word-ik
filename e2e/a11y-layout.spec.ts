import { TOTAL_JOBS, expect, fromLinkNotice, openDoors, seriousA11yIssues, test } from './fixtures';

// Checks that the doors view and the two school pages share. The path page has its own,
// stricter sizes: path.spec.ts.

for (const lang of ['nl', 'en', 'ua'] as const) {
  test(`no serious or critical accessibility issues with the link notice (${lang})`, async ({ page }) => {
    await openDoors(page, `#s=8876677665&g=arts&l=${lang}`);
    await expect(fromLinkNotice(page)).toHaveCount(1);
    expect(await seriousA11yIssues(page)).toEqual([]);
  });
}

// Phones: the small header buttons answer a finger in a larger area than they show, the
// switcher and the footer link are finger-sized, and no larger area takes a tap from a
// door, a slider, a preset or another button (checked with elementFromPoint).
test('phones: larger touch areas that take nothing from their neighbours', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'phone sizes only');
  for (const size of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(size);
    for (const path of ['/deuren.html#l=nl', '/deuren.html#s=6666666666&g=dierenarts&l=ua', '/onderbouw.html#n=havo&l=nl', '/bovenbouw.html#n=vwo&l=en']) {
      await page.goto('about:blank');
      await page.goto(path);
      await expect(page.locator('.door')).toHaveCount(TOTAL_JOBS);
      const m = await page.evaluate(() => {
        const panel = document.querySelector('.col-sliders');
        const panelTop = panel && getComputedStyle(panel).position === 'fixed' ? panel.getBoundingClientRect().top : innerHeight;
        const owns = (el: Element, x: number, y: number) => {
          const hit = document.elementFromPoint(x, y);
          return hit !== null && (hit === el || el.contains(hit));
        };
        const name = (el: Element) => `${el.className || el.tagName} "${(el.textContent ?? '').trim().slice(0, 20)}"`;
        const stolen: string[] = [];
        const targets = '.door, .preset-btn, .slider-list input, .nav-item, .footer-links .link-btn, [role="radio"], .choice-row button, .lang-btn, .help-btn';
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
        const heights = (sel: string) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect().height);
        // "How it works" comes before the privacy note.
        const linksEl = document.querySelector('.footer-links');
        const privacyEl = document.querySelector('.footer-privacy');
        const linksFirst =
          linksEl !== null && privacyEl !== null && (linksEl.compareDocumentPosition(privacyEl) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
        return { stolen, missed, footer: heights('.footer-links .link-btn'), nav: heights('.nav-item'), linksFirst };
      });
      const where = `${size.width}x${size.height} ${path}`;
      expect(m.stolen, `taps that land on another element (${where})`).toEqual([]);
      expect(m.missed, `larger touch areas (${where})`).toEqual([]);
      expect(m.footer.length, `footer links (${where})`).toBe(1);
      for (const h of m.footer) expect(h, `footer link height (${where})`).toBeGreaterThanOrEqual(36);
      expect(m.linksFirst, `footer link before the privacy note (${where})`).toBe(true);
      expect(m.nav.length, `switcher (${where})`).toBe(path.startsWith('/deuren') ? 5 : 3);
      for (const h of m.nav) expect(h, `switcher height (${where})`).toBeGreaterThanOrEqual(44);
    }
  }
});
