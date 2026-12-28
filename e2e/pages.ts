import type { Page } from '@playwright/test';

// What the tests of the pages share (path.spec.ts, cards.spec.ts, school.spec.ts): the
// phones, what a child can read, the words these pages never say, and the sizes.

export const LANGS = ['nl', 'en', 'ua'] as const;
export const PHONES = [{ width: 390, height: 844 }, { width: 320, height: 700 }];

/**
 * What a child can read right now: every text inside the viewport that nothing covers,
 * `rest` without the number between − and +; and the line at `status`, which says what a
 * press did, with whether it is among the readable texts.
 */
export function readNow(statusSelector: string) {
  const all: string[] = [];
  const rest: string[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const el = node.parentElement;
    if (!el || !node.data.trim() || el.closest('.visually-hidden, dialog, script, noscript')) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const b = range.getBoundingClientRect();
    if (b.width === 0 || b.top < 0 || b.left < 0 || b.bottom > innerHeight || b.right > innerWidth) continue;
    const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    if (!hit || !(el === hit || el.contains(hit) || hit.contains(el))) continue;
    all.push(node.data);
    if (!el.closest('.grade')) rest.push(node.data);
  }
  const line = document.querySelector(statusSelector)?.textContent ?? '';
  return {
    all: all.join('|'),
    rest: rest.join('|'),
    status: line,
    statusReadable: all.some((s) => line.includes(s)),
  };
}

/** readNow() in the page. */
export const readable = (page: Page, status: string) => page.evaluate(readNow, status);

/** The number of steps in a Dutch text of the page; 0 when it says the flag is reached. */
export const stepsIn = (text: string) => Number(/nog (\d+) stap/i.exec(text)?.[1] ?? 0);

/** Locks, doors, closed states and verdicts: words the pages never say, in each language. */
export const NEVER: Readonly<Record<(typeof LANGS)[number], RegExp>> = {
  nl: /🔒|\bslot\b|\bdicht\b|gesloten|\bniet open\b|leer niks|niet genoeg|\bte laag\b|gemiddeld|niet op deze route|geen recht|\bkan niet\b|kun je niet|mag niet|onmogelijk|afgewezen|\bdeur/i,
  en: /🔒|\block(ed)?\b|\bclosed\b|\bshut\b|\bnot open\b|study nothing|not enough|\btoo low\b|\baverage\b|not on this route|no right|\bcannot\b|can['’]t|not allowed|impossible|rejected|(?<!people’s )\bdoor/i,
  ua: /🔒|замк|замок|закрит(?!и)|зачинен|не відкрит|не відчинен|нічого не вчу|не вистачає|замало|середн(?!ьо|ьої школи)|не на цьому шляху|не має права|не можна|не можеш|неможлив|відмовлено|двер/i,
};

/** Every word of the page: its text, its title and the names only a screen reader hears. */
export const said = (page: Page) =>
  page.evaluate(() =>
    [document.body.innerText, document.title, ...[...document.querySelectorAll('[aria-label], [title]')].map((e) => `${e.getAttribute('aria-label')} ${e.getAttribute('title')}`)].join('\n'),
  );

/** Sideways scroll, the smallest text and target, and text that sticks out of its box or the screen. */
export const sizes = (page: Page) =>
  page.evaluate(() => {
    const small: string[] = [];
    const out: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      const el = node.parentElement;
      if (!el || !node.data.trim() || !el.getClientRects().length || el.closest('.visually-hidden, .help-text')) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 14) small.push(`${size}px "${node.data.trim().slice(0, 40)}"`);
      const range = document.createRange();
      range.selectNodeContents(node);
      const t = range.getBoundingClientRect();
      const box = el.closest('button, a, .nav-item, .stone-box, .path-goal, .also, .link-notice, .about, .grades-list li, .grades-change, .grades, label, summary') ?? document.documentElement;
      const b = box.getBoundingClientRect();
      if (t.left < Math.max(0, b.left) - 0.5 || t.right > Math.min(innerWidth, b.right) + 0.5) out.push(node.data.trim());
    }
    const targets: string[] = [];
    for (const el of document.querySelectorAll('button, a, input, label, summary, [role="button"]')) {
      const b = el.getBoundingClientRect();
      if (b.width === 0) continue;
      if (b.width < 44 || b.height < 44) targets.push(`${Math.round(b.width)}x${Math.round(b.height)} "${(el.textContent ?? '').trim().slice(0, 30)}"`);
    }
    return { sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth, small, out, targets };
  });
