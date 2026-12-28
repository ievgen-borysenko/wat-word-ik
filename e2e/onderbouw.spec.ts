import type { Page } from '@playwright/test';
import { TOTAL_JOBS, expect, hash, openSchool, test } from './fixtures';

// The onderbouw page (onderbouw.html): a profession first, then the way to it from a school
// level and a profile. The checks over every profession and choice are in school.spec.ts.

const choice = (page: Page, key: string) => page.locator(`main [role="radio"][data-key="${key}"]`);
const stop = (page: Page, id: string) => page.locator(`.stone[data-stop="${id}"]`);
const status = (page: Page) => page.locator('.path-left > p').first();
const rule = (page: Page) => page.locator('.rule li');
const card = (page: Page, id: string) => page.locator(`.profs [data-id="${id}"] .prof`);

test('the first screen: the cards of all professions, how many fit now, and a filter by kind of work', async ({ page }) => {
  await openSchool(page, 'onderbouw', '#l=nl');
  await expect(page).toHaveTitle('Wat word ik? - Onderbouw');
  await expect(page.locator('main h2')).toHaveText('Wat lijkt je leuk?');
  await expect(page.locator('.job')).toHaveCount(TOTAL_JOBS);
  await expect(page.locator('.now-link')).toHaveText(/^23 beroepen passen nu havo · nog geen profiel Bekijk alle beroepen/);
  await page.locator('.pick-field').nth(1).click();
  expect(await page.locator('.job').count()).toBeLessThan(TOTAL_JOBS);
  await page.locator('.pick-field').first().click();
  await expect(page.locator('.job')).toHaveCount(TOTAL_JOBS);
  await expect.poll(() => hash(page)).toBe('#n=havo&l=nl');
});

test('a card opens the way, and the way follows each choice: Arts', async ({ page }) => {
  await openSchool(page, 'onderbouw', '#l=nl');
  await page.locator('.job[data-id="arts"]').click();
  await expect(page.locator('main.path h2')).toHaveText('Arts');
  await expect(page.locator('main.path h2')).toBeFocused();
  await expect(status(page)).toHaveText('Nog 3 stappen op je weg');
  await expect(page.locator('.stone h3')).toHaveText(['Mijn niveau', 'Mijn profiel', 'vwo 5 of 1 jaar hbo', 'wo']);
  await expect(stop(page, 'level')).toContainText('Hiervoor ga je na school naar de universiteit (wo).');
  await expect(stop(page, 'level')).toContainText('Met havo is de weg langer: eerst vwo 5 of 1 jaar hbo.');
  await expect(stop(page, 'profile')).toHaveClass(/is-here/);
  await expect(stop(page, 'profile').locator('.stop-result')).toHaveText('Kies een profiel dat past: N&T of N&G. Daar hoort ook een extra vak bij.');
  await expect(stop(page, 'study')).toContainText('Opleiding: Geneeskunde.');

  await choice(page, 'vwo').click();
  await expect(status(page)).toHaveText('Nog 2 stappen op je weg');
  await expect(stop(page, 'level').locator('.stone-left')).toHaveText('✓ past');
  await choice(page, 'em').click();
  await expect(stop(page, 'profile').locator('.stop-result')).toHaveText('Jij hebt E&M. Hiervoor is een ander profiel nodig: N&T of N&G. Daar hoort ook een extra vak bij.');
  await choice(page, 'ng').click();
  await expect(status(page)).toHaveText('Nog 1 stap op je weg');
  await expect(stop(page, 'profile').locator('.stop-result')).toHaveText('N&G past, met een extra vak: natuurkunde. Dat vak kies je in de bovenbouw.');
  await expect(page.locator('.path-choices')).toHaveText('vwo · N&G');
  await expect.poll(() => hash(page)).toBe('#n=vwo&p=ng&g=arts&l=nl');

  // Something that fits says so.
  await choice(page, 'none').click();
  await page.goBack();
  await page.locator('.job[data-id="advocaat"]').click();
  await expect(status(page)).toHaveText('✓ Dit past!');
  await expect(page.locator('.stone.is-here')).toHaveCount(0);
});

test('a longer way names its schools: from vmbo over mbo or havo', async ({ page }) => {
  await openSchool(page, 'onderbouw', '#n=bbkb&g=advocaat&l=nl');
  const titles = page.locator('.stone h3');
  await expect(titles).toHaveText(['Mijn niveau', 'Mijn richting', 'mbo 2', 'mbo 4', 'hbo', 'wo']);
  await expect(status(page)).toHaveText('Nog 3 stappen op je weg');
  await choice(page, 'gltl').click();
  await expect(titles).toHaveText(['Mijn niveau', 'Mijn richting', 'havo 4', 'vwo 5 of 1 jaar hbo', 'wo']);
  await openSchool(page, 'onderbouw', '#n=gltl&g=mechatronica-engineer&l=nl');
  await expect(titles).toHaveText(['Mijn niveau', 'Mijn richting', 'mbo 4 of havo 4', 'hbo']);
  await expect(stop(page, 'mbo4-havo4')).toContainText('Op de havo kies je een profiel. Dit past: N&T.');
  await page.locator('.rule summary').click();
  await expect(rule(page).filter({ hasText: 'Via mbo 4 gelden de profieleisen niet.' })).toHaveCount(1);
  // A direction never takes away: it only says what fits best.
  await openSchool(page, 'onderbouw', '#n=gltl&g=verpleegkundige&l=nl');
  for (const [key, text] of [['zorg', 'Zorg en welzijn: dat past het best.'], ['techniek', 'Techniek: dat kan ook.'], ['none', 'Je kunt elke richting kiezen.']] as const) {
    await choice(page, key).click();
    await expect(stop(page, 'profile').locator('.stop-result')).toHaveText(text);
    await expect(status(page)).toHaveText('✓ Dit past!');
  }
});

test('the exact rule: by profile, for the level, with its check and the footnote to catch up', async ({ page }) => {
  await openSchool(page, 'onderbouw', '#n=havo&p=cm&g=software-engineer&l=en');
  await page.locator('.rule summary').click();
  await expect(rule(page)).toHaveText([
    'This is the rule from havo.',
    'Directly with N&T, N&G or E&M.',
    'With C&M: maths A as well.',
    'Checked against the Dutch admission regulation (Ratho) of 1 September 2026, programme Technische Informatica.',
  ]);
  // The rule for vwo pupils is another one.
  await choice(page, 'vwo').click();
  await expect(rule(page)).toHaveText([
    'This is the rule from vwo.',
    'Every profile gets you in directly.',
    'Checked against the Dutch admission regulation (Ratho) of 1 September 2026: it has no extra profile rules for Technische Informatica.',
  ]);
  await openSchool(page, 'onderbouw', '#n=vwo&p=ng&g=electrical-engineer&l=en');
  await expect(stop(page, 'profile').locator('.stop-result')).toContainText('N&T');
  await page.locator('.rule summary').click();
  await expect(rule(page).nth(2)).toHaveText('With N&G, E&M or C&M: another profile is needed.');
  await expect(rule(page).nth(3)).toHaveText(/^With N&G some universities let you catch up physics and maths B/);
  // mbo has no such rule.
  await openSchool(page, 'onderbouw', '#g=kok&l=en');
  await expect(page.locator('.rule')).toHaveCount(0);
});

test('a profession without a diploma has no stops', async ({ page }) => {
  await openSchool(page, 'onderbouw', '#n=bbkb&g=orderpicker&l=nl');
  await expect(status(page)).toHaveText('✓ Dit past!');
  await expect(page.locator('.path-choices')).toHaveText('geen diploma nodig');
  await expect(page.locator('.stone')).toHaveCount(0);
  await expect(page.locator('.path-plain')).toBeVisible();
});

test('all professions: a press says what fits now and what is on the way again, and a card opens its way', async ({ page }) => {
  await openSchool(page, 'onderbouw', '#n=havo&p=nt&l=nl');
  await page.locator('.now-link').click();
  await expect(page.locator('main h2')).toHaveText('Alle beroepen');
  await expect(page.locator('main h2')).toBeFocused();
  await expect(card(page, 'arts').locator('.prof-left')).toHaveText('nog 2 stappen');
  await expect(card(page, 'arts').locator('.prof-needs')).toHaveText('vak erbij: biologie, eerst vwo 5 of 1 jaar hbo');
  await expect(card(page, 'journalist').locator('.prof-needs')).toHaveText('na school: hbo');
  const toggle = page.locator('.grades-toggle');
  if (await toggle.isVisible()) await toggle.click();
  await choice(page, 'vwo').click();
  const change = page.locator('.grades-change');
  await expect(change).toHaveText(/^vwo Nu erbij: .+ en nog 3$/);
  await expect(page.locator('.prof-new')).toHaveCount(5);
  await expect(page.locator('main [aria-live]')).toHaveText(/^vwo\. 33 beroepen passen nu\. Nu erbij: /);
  await choice(page, 'cm').click();
  await expect(change).toHaveText(/^C&M .*Weer onderweg: /);
  await expect(card(page, 'arts').locator('.prof-needs')).toHaveText('ander profiel nodig: N&T of N&G, extra vak erbij');
  await choice(page, 'gltl').click();
  await choice(page, 'groen').click();
  await expect(change).toHaveText('Groen Alle beroepen blijven gelijk.');
  await expect(card(page, 'hovenier').locator('.prof-needs')).toHaveText('na school: mbo 2-3, past bij jouw richting');
  await expect(card(page, 'kok').locator('.prof-needs')).toHaveText('na school: mbo 2-3, past het best bij Economie');

  if (await toggle.isVisible()) await toggle.click();
  await card(page, 'kok').click();
  await expect(page.locator('main.path h2')).toHaveText('Kok');
  await expect.poll(() => hash(page)).toBe('#n=gltl&p=groen&g=kok&l=nl');
  // Back to the cards, on the one it came from.
  await page.goBack();
  await expect(card(page, 'kok')).toBeFocused();
  await expect(card(page, 'kok')).toBeInViewport();
  await page.goForward();
  await page.locator('.nav-views .nav-item').nth(1).click();
  await expect(card(page, 'kok').locator('.prof-mine')).toHaveText('Mijn beroep');
});

test('Back and Forward walk through the screens and keep the choices', async ({ page }) => {
  await openSchool(page, 'onderbouw', '#l=nl');
  await page.locator('.job[data-id="apotheker"]').click();
  await choice(page, 'vwo').click();
  await choice(page, 'nt').click();
  await expect(status(page)).toHaveText('✓ Dit past!');
  await page.locator('.back').click();
  await expect(page.locator('.job[data-id="apotheker"]')).toBeFocused();
  await expect(page.locator('.now-choices')).toHaveText('vwo · N&T');
  await page.locator('.nav-views .nav-item').nth(1).click();
  await expect(page.locator('.prof')).toHaveCount(TOTAL_JOBS);
  await page.goBack();
  await expect(page.locator('main.pick')).toBeVisible();
  await page.goBack();
  await expect(status(page)).toHaveText('✓ Dit past!');
  await page.goBack();
  await expect(page.locator('main.pick')).toBeVisible();
  await expect(page.locator('.now-choices')).toHaveText('vwo · N&T');
  await page.goForward();
  await expect(page.locator('main.path h2')).toHaveText('Apotheker');
  await expect(page.locator('.path-choices')).toHaveText('vwo · N&T');
});

test('the buttons are radio groups: one tab stop each, arrows, Home and End move the choice', async ({ page }, testInfo) => {
  await openSchool(page, 'onderbouw', '#g=arts&l=en');
  await choice(page, 'havo').focus();
  await page.keyboard.press('ArrowRight');
  await expect(choice(page, 'vwo')).toBeFocused();
  await expect(choice(page, 'vwo')).toHaveAttribute('aria-checked', 'true');
  await expect(choice(page, 'havo')).toHaveAttribute('aria-checked', 'false');
  await page.keyboard.press('Home');
  await expect(choice(page, 'bbkb')).toBeFocused();
  await expect(choice(page, 'bbkb')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(choice(page, 'vwo')).toBeFocused();
  // Tab leaves the levels and lands on the chosen profile button (Safari's Tab skips buttons by default).
  if (testInfo.project.name === 'webkit') await choice(page, 'none').focus();
  else await page.keyboard.press('Tab');
  await expect(choice(page, 'none')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(choice(page, 'nt')).toBeFocused();
  await expect(choice(page, 'nt')).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => hash(page)).toBe('#n=vwo&p=nt&g=arts&l=en');
  await expect(page.getByRole('radiogroup', { name: 'My school level' })).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'My profile' })).toBeVisible();
  // Screen readers hear what the last press did.
  await expect(page.locator('main [aria-live]')).toHaveText(/^vwo · N&T\. /);
});

test('arrowing through the levels keeps the havo/vwo profile while it passes vmbo', async ({ page }) => {
  await openSchool(page, 'onderbouw', '#n=vwo&p=nt&g=arts&l=en');
  await choice(page, 'vwo').focus();
  await page.keyboard.press('ArrowRight');
  await expect(choice(page, 'bbkb')).toHaveAttribute('aria-checked', 'true');
  await expect(choice(page, 'none')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(choice(page, 'havo')).toHaveAttribute('aria-checked', 'true');
  await expect(choice(page, 'nt')).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => hash(page)).toBe('#n=havo&p=nt&g=arts&l=en');
});

test('old links open with their state; a reload, a pasted link, garbage and keys of other pages', async ({ page }) => {
  // The addresses the earlier page wrote.
  await openSchool(page, 'onderbouw', '#n=gltl&p=techniek&l=en');
  await expect(page.locator('main.pick')).toBeVisible();
  await expect(page.locator('.now-choices')).toHaveText('vmbo-gl/tl · Technology');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB');
  await page.reload();
  await expect(page.locator('.now-choices')).toHaveText('vmbo-gl/tl · Technology');
  expect(await hash(page)).toBe('#n=gltl&p=techniek&l=en');

  await page.evaluate(() => (location.hash = '#n=vwo&p=ng&l=ua'));
  await expect(page.locator('.now-choices')).toHaveText('vwo · N&G');
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');

  await openSchool(page, 'onderbouw', '#n=mavo&p=zorg&g=astronaut&l=nl');
  await expect(page.locator('.now-choices')).toHaveText('havo · nog geen profiel');
  await expect.poll(() => hash(page)).toBe('#n=havo&l=nl');

  await openSchool(page, 'onderbouw', '#s=8876677665&g=arts&n=vwo&p=em&v=1');
  await expect(page.locator('.path-choices')).toHaveText('vwo · E&M');
  await expect(page.locator('main.path h2')).toHaveText('Doctor');
  await expect.poll(() => hash(page)).toBe('#n=vwo&p=em&g=arts');
});

test('"How it works" explains the words of the page once, and gives the focus back', async ({ page }) => {
  await openSchool(page, 'onderbouw', '#l=nl');
  for (const opener of [page.locator('.help-btn'), page.locator('.path-footer .link-btn')]) {
    await opener.click();
    const about = page.locator('.about-dialog');
    await expect(about).toBeVisible();
    for (const word of ['Een profiel is', 'Wiskunde A gaat', 'Vmbo-bb en vmbo-kb zijn', 'demodata']) await expect(about).toContainText(word);
    await page.keyboard.press('Escape');
    await expect(about).toBeHidden();
    await expect(opener).toBeFocused();
  }
});
