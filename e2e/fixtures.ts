import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Locator, type Page } from '@playwright/test';

/** The built site under test; `vite preview` serves this folder. */
const DIST = resolve(import.meta.dirname, '..', 'dist');

/** What the page may request: its origin and, per path, the expected kind and content type. */
export interface SitePolicy {
  origin: string;
  paths: Map<string, { resource: 'document' | 'script' | 'stylesheet'; type: RegExp }>;
}

/**
 * The pages (the path page, the doors view, deuren.html, the onderbouw view,
 * onderbouw.html, and the bovenbouw view, bovenbouw.html) may load themselves and the
 * files in dist/assets/, nothing else (read from
 * the folder, not trusted from the server: `vite preview` answers any unknown
 * path with index.html and status 200).
 */
export function sitePolicy(origin: string, dist = DIST): SitePolicy {
  const paths: SitePolicy['paths'] = new Map([
    ['/', { resource: 'document', type: /^text\/html\b/ }],
    ['/index.html', { resource: 'document', type: /^text\/html\b/ }],
    ['/deuren.html', { resource: 'document', type: /^text\/html\b/ }],
    ['/onderbouw.html', { resource: 'document', type: /^text\/html\b/ }],
    ['/bovenbouw.html', { resource: 'document', type: /^text\/html\b/ }],
  ]);
  for (const name of readdirSync(resolve(dist, 'assets'))) {
    if (name.endsWith('.js')) paths.set(`/assets/${name}`, { resource: 'script', type: /^(?:text|application)\/javascript\b/ });
    else if (name.endsWith('.css')) paths.set(`/assets/${name}`, { resource: 'stylesheet', type: /^text\/css\b/ });
  }
  return { origin, paths };
}

/**
 * Why a request is not one the page may make, or null when it is: a GET to the
 * page's origin, without a query string or fragment (data in a URL ends up in
 * the host's logs), for the page or one of its built assets, of the matching
 * kind (the page loaded as a document, a script as a script, a stylesheet as a
 * stylesheet; the page's own file fetched as an image is refused). data: URLs
 * never leave the browser and pass.
 */
export function requestProblem(
  req: { url: string; method: string; resourceType: string },
  policy: SitePolicy,
): string | null {
  if (req.url.startsWith('data:')) return null;
  const what = `${req.method} ${req.resourceType} ${req.url}`;
  const u = new URL(req.url);
  if (req.method !== 'GET') return `${what}: only GET is expected`;
  if (u.origin !== policy.origin) return `${what}: leaves the page origin`;
  if (req.url.includes('?')) return `${what}: carries a query string`;
  if (u.hash !== '') return `${what}: carries a fragment`;
  const expected = policy.paths.get(u.pathname);
  if (!expected) return `${what}: not the page or one of its assets`;
  if (req.resourceType !== expected.resource) return `${what}: expected as ${expected.resource}`;
  return null;
}

export interface GuardFindings {
  requests: string[];
  errors: string[];
  csp: string[];
}

/**
 * Records, from now on, everything on `page` (and its context) that the page
 * must not do:
 *   - every request that requestProblem() refuses;
 *   - every response to an allowed request: status 200 (or 304) and the content
 *     type that matches the file, so a missing file answered with index.html is
 *     caught;
 *   - every WebSocket: none at all;
 *   - console errors and uncaught page errors;
 *   - Content-Security-Policy violation events (a blocked load never becomes a
 *     request, so this is where a load the CSP stopped shows up).
 * Returns the findings so far; the caller decides what to expect of them.
 */
export async function attachGuard(page: Page, policy: SitePolicy): Promise<() => GuardFindings> {
  const found: GuardFindings = { requests: [], errors: [], csp: [] };
  page.context().on('request', (req) => {
    const problem = requestProblem({ url: req.url(), method: req.method(), resourceType: req.resourceType() }, policy);
    if (problem) found.requests.push(problem);
  });
  page.context().on('response', (res) => {
    const u = new URL(res.url());
    const expected = policy.paths.get(u.pathname);
    if (u.origin !== policy.origin || !expected) return;
    const contentType = res.headers()['content-type'] ?? '';
    if (res.status() !== 200 && res.status() !== 304) found.requests.push(`${u.pathname}: status ${res.status()}`);
    else if (res.status() === 200 && !expected.type.test(contentType)) {
      found.requests.push(`${u.pathname}: content type ${contentType}`);
    }
  });
  page.on('websocket', (ws) => found.requests.push(`WebSocket ${ws.url()}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') found.errors.push(`console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => found.errors.push(`page error: ${err.message}`));

  await page.exposeFunction('__reportCspViolation', (text: string) => {
    found.csp.push(text);
  });
  await page.addInitScript(() => {
    const report = (window as unknown as { __reportCspViolation: (text: string) => void }).__reportCspViolation;
    document.addEventListener(
      'securitypolicyviolation',
      (e) => report(`${e.effectiveDirective} blocked ${e.blockedURI || '(inline)'} in ${e.sourceFile}:${e.lineNumber}`),
      true,
    );
  });
  return () => found;
}

/**
 * Every test runs under the guard (see attachGuard); its findings must be empty
 * when the test body is done, so a test only has to use the page. e2e/guard.spec.ts
 * checks that the guard reports a page that misbehaves.
 */
export const test = base.extend<{ guard: void }>({
  guard: [
    async ({ page, baseURL }, use) => {
      if (!baseURL) throw new Error('baseURL is not set in playwright.config.ts');
      const findings = await attachGuard(page, sitePolicy(new URL(baseURL).origin));
      await use();
      const { requests, errors, csp } = findings();
      expect(requests, 'requests that are not plain GETs of the page and its assets').toEqual([]);
      expect(errors, 'console and page errors').toEqual([]);
      expect(csp, 'Content-Security-Policy violations').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export const TOTAL_JOBS = 36;

/** Opens `path` as a fresh page load: from the same page with another hash it would only be a `hashchange`. */
async function freshLoad(page: Page, path: string): Promise<void> {
  if (page.url() !== 'about:blank') await page.goto('about:blank');
  await page.goto(path);
}

/** Opens the path page, optionally with a hash such as `#s=6666666666&g=kok&l=nl`, and waits for the picker or the path. */
export async function openPath(page: Page, hash = ''): Promise<void> {
  await freshLoad(page, `/${hash}`);
  await expect(page.locator('main.pick, main.path')).toBeVisible();
}

/** Opens the doors view, optionally with a hash, and waits for its doors. */
export async function openDoors(page: Page, hash = ''): Promise<void> {
  await freshLoad(page, `/deuren.html${hash}`);
  await expect(page.locator('.door')).toHaveCount(TOTAL_JOBS);
}

/** The link to a page in the switcher at the top. The page it is on, and its age group, are no links. */
export const navLink = (page: Page, to: 'index' | 'deuren' | 'onderbouw' | 'bovenbouw'): Locator =>
  page.locator(`.page-nav a[href^="${to === 'index' ? './' : `${to}.html`}#"]`);

export const sliders = (page: Page): Locator => page.getByRole('slider');

/** Quick-start buttons in their fixed order: all 3, all 6, all 9. */
export const preset = (page: Page, grade: 3 | 6 | 9): Locator =>
  page.locator('.presets button').nth({ 3: 0, 6: 1, 9: 2 }[grade]);

/** Clicks a preset and waits until every slider has arrived (the preset animates). */
export async function applyPreset(page: Page, grade: 3 | 6 | 9): Promise<void> {
  await preset(page, grade).click();
  const all = sliders(page);
  for (let i = 0; i < (await all.count()); i++) await expect(all.nth(i)).toHaveValue(String(grade));
}

/** Waits until running CSS animations and transitions (dialog fade-in, door swing) have finished. */
export async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    // Two frames first, so an animation started by the last click exists before we wait for it.
    for (let i = 0; i < 2; i++) await new Promise((done) => requestAnimationFrame(done));
    // An endless animation (the "drag me" nudge on the first slider) never finishes: skip it.
    const finite = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.all(finite.map((a) => a.finished.catch(() => undefined)));
  });
}

/** The goal display: the banner in the header (desktop) or the line under the counts (narrow screens). */
export const goalDisplay = (page: Page): Locator =>
  page.locator('.goal-banner, .summary-goal').filter({ visible: true });

/** The "grades came from a link" notice that CSS shows: in the summary (wide) or the panel (narrow). */
export const fromLinkNotice = (page: Page): Locator => page.locator('.from-link').filter({ visible: true });

/** The current URL hash, as the page wrote it. */
export const hash = (page: Page): Promise<string> => page.evaluate(() => location.hash);

/** Wide sans-serif fonts: Verdana on macOS and Windows, DejaVu Sans on Linux. */
const WIDE_FONTS = 'Verdana, "DejaVu Sans", sans-serif';
/** Arial-width fonts, for comparison. */
const NARROW_FONTS = 'Arial, "Liberation Sans", Helvetica, sans-serif';

/**
 * Makes every page loaded from now on use a wide system font, through the CSSOM before
 * the page's scripts run (the page's CSP refuses a <style> tag). The layout must not
 * depend on the machine's default font: CI once failed at 320px with a wider system
 * font than the one the layout was tuned on.
 */
export async function useWideFont(page: Page): Promise<void> {
  await page.addInitScript((fonts) => {
    const apply = () => document.documentElement?.style.setProperty('font-family', fonts, 'important');
    apply();
    document.addEventListener('DOMContentLoaded', apply);
  }, WIDE_FONTS);
}

/**
 * The headline or the goal line, whichever the summary shows, when its line clamp cuts
 * it (more text than its lines hold); null when it shows whole. Phones at least 700 px
 * high give it room for its whole sentence; lower ones keep it to one line on purpose.
 */
export async function cutSummaryLine(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const shown = [...document.querySelectorAll('.headline, .summary-goal')].find(
      (el) => el.getClientRects().length > 0 && getComputedStyle(el).display !== 'none',
    );
    if (!shown) return null;
    const cut = shown.scrollHeight > shown.clientHeight + 1 || shown.scrollWidth > shown.clientWidth + 1;
    return cut ? (shown.textContent ?? '').trim() : null;
  });
}

/** Arial and the Linux font made to its metrics. */
const ARIAL_FONTS = 'Arial, "Liberation Sans"';

/**
 * Makes every page loaded from now on use a font with the same metrics on every
 * platform: Arial on macOS and Windows, Liberation Sans on Linux (Playwright's
 * `install --with-deps` puts it on CI's runner). A promise about what fits on one
 * screen is checked in it, so it means the same on every machine; the machine's own
 * default font varies (CI's Linux default, DejaVu Sans, is about as wide as Verdana).
 */
export async function useArialFont(page: Page): Promise<void> {
  await page.addInitScript((fonts) => {
    const apply = () => document.documentElement?.style.setProperty('font-family', fonts, 'important');
    apply();
    document.addEventListener('DOMContentLoaded', apply);
  }, ARIAL_FONTS);
}

/** On a loaded page after useArialFont: Arial or Liberation Sans is really installed and in effect. */
export async function expectArialFont(page: Page): Promise<void> {
  // A missing font falls back to the generic family that follows it: if Arial and
  // Liberation Sans were both missing, these two stacks would measure differently.
  const [serif, mono] = await page.evaluate((fonts) => {
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return [0, 1];
    return ['serif', 'monospace'].map((generic) => {
      ctx.font = `16px ${fonts}, ${generic}`;
      return ctx.measureText('Wat word ik? NL EN UA Demodata').width;
    });
  }, ARIAL_FONTS);
  expect(serif, 'Arial or Liberation Sans must be installed for this test').toBe(mono);
  await expect(page.locator('html')).toHaveCSS('font-family', /^Arial, "?Liberation Sans"?$/);
}

/** On a loaded page after useWideFont: the variant only proves something when a wide font is really installed. */
export async function expectWideFont(page: Page): Promise<void> {
  const ratio = await page.evaluate(
    ([wide, narrow]) => {
      const ctx = document.createElement('canvas').getContext('2d');
      if (!ctx) return 0;
      const width = (fonts: string) => {
        ctx.font = `16px ${fonts}`;
        return ctx.measureText('Wat word ik? NL EN UA Demodata').width;
      };
      return width(wide ?? '') / width(narrow ?? '');
    },
    [WIDE_FONTS, NARROW_FONTS],
  );
  expect(ratio, 'a wide font (Verdana or DejaVu Sans) must be installed for this test').toBeGreaterThan(1.08);
  await expect(page.locator('html')).toHaveCSS('font-family', /Verdana|DejaVu Sans/);
}

/**
 * Serious and critical axe findings, one readable line each. Runs after the
 * animations settle: colour contrast measured mid-fade is not the real contrast.
 */
export async function seriousA11yIssues(page: Page): Promise<string[]> {
  return a11yIssues(page, ['serious', 'critical']);
}

/** The same for every impact, or only for the ones asked for. */
export async function a11yIssues(page: Page, impacts?: readonly string[]): Promise<string[]> {
  await settle(page);
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((v) => !impacts || impacts.includes(v.impact ?? ''))
    .map((v) => `${v.id} (${v.impact}): ${v.help} - ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/**
 * The accessible name of a door on a school page whose state comes with this line (the
 * step, or what is needed): "Name: state: line", then ". Full name" when the door shows
 * a shorter one. Under the door only the state word shows; the line is in the name.
 */
export function withDoorLine(line: string | RegExp): RegExp {
  const body =
    typeof line === 'string' ? line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : line.source.replace(/^\^/, '').replace(/\$$/, '');
  return new RegExp(`^[^:]+: [^:]+: (?:${body})(?:\\. .+)?$`);
}
