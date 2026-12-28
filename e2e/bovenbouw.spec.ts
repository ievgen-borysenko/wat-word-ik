import type { Page } from '@playwright/test';
import { expect, hash, openSchool, test } from './fixtures';
import { pasteLink } from './pages';

// The bovenbouw page (bovenbouw.html): the way of the onderbouw page with the exam subjects
// as a stop of its own, the rule in full and the dates to apply. The checks over every
// profession and choice are in school.spec.ts, the screens they share in onderbouw.spec.ts.

const choice = (page: Page, key: string) => page.locator(`main [role="radio"][data-key="${key}"]`);
const box = (page: Page, key: string) => page.locator(`main .extra-box[data-key="${key}"]`);
const stop = (page: Page, id: string) => page.locator(`.stone[data-stop="${id}"]`);
const status = (page: Page) => page.locator('.path-left > p').first();
const rule = (page: Page) => page.locator('.rule li');

test('the subjects are a stop: only the boxes the study asks for, one step for each group', async ({ page }) => {
  await openSchool(page, 'bovenbouw', '#n=havo&p=cm&g=mechatronica-engineer&l=nl');
  await expect(page).toHaveTitle('Wat word ik? - Bovenbouw');
  await expect(page.locator('.stone h3')).toHaveText(['Mijn niveau', 'Mijn profiel', 'Mijn extra vakken', 'hbo']);
  await expect(status(page)).toHaveText('Nog 2 stappen op je weg');
  await expect(stop(page, 'subjects')).toHaveClass(/is-here/);
  await expect(stop(page, 'subjects').locator('.stop-need')).toHaveText('Nodig bij C&M: (wiskunde A of wiskunde B) en (natuurkunde, nlt, o&o of PgP-T).');
  await expect(stop(page, 'subjects').locator('label')).toHaveText(['wiskunde A', 'wiskunde B', 'natuurkunde']);
  await box(page, 'wiskunde-a').check();
  await expect(status(page)).toHaveText('Nog 1 stap op je weg');
  await expect(page.locator('.path-choices')).toHaveText('havo · C&M · 1 vak erbij');
  await expect(stop(page, 'subjects').locator('.stop-result')).toHaveText('Nog erbij: natuurkunde.');
  await box(page, 'natuurkunde').check();
  await expect(status(page)).toHaveText('✓ Dit past!');
  await expect(stop(page, 'subjects').locator('.stop-result')).toHaveText('Je hebt wiskunde A en natuurkunde. Dat past.');
  await expect.poll(() => hash(page)).toBe('#n=havo&p=cm&x=wa.na&g=mechatronica-engineer&l=nl');

  // Another profile asks for nothing more.
  await choice(page, 'nt').click();
  await expect(stop(page, 'subjects')).toHaveText(/Met N&T heb je geen extra vak nodig\./);
  await expect(box(page, 'natuurkunde')).toHaveCount(0);
});

test('another profile comes before its subjects; without a profile the boxes of all profiles show', async ({ page }) => {
  await openSchool(page, 'bovenbouw', '#n=vwo&p=em&g=arts&l=nl');
  await expect(stop(page, 'subjects')).toHaveCount(0);
  await expect(stop(page, 'profile').locator('.stop-result')).toHaveText('Jij hebt E&M. Hiervoor is een ander profiel nodig: N&T of N&G. Daar hoort ook een extra vak bij.');
  await choice(page, 'none').click();
  await expect(stop(page, 'subjects').locator('.stop-need')).toHaveText('Nodig bij N&T: biologie. Nodig bij N&G: natuurkunde.');
  await box(page, 'natuurkunde').check();
  await expect(stop(page, 'profile').locator('.stop-result')).toHaveText('Kies een profiel dat past: N&G.');
  await choice(page, 'ng').click();
  await expect(status(page)).toHaveText('✓ Dit past!');
  // From havo the same subjects, and one more school.
  await choice(page, 'havo').click();
  await expect(status(page)).toHaveText('Nog 1 stap op je weg');
  await expect(stop(page, 'vwo5-propedeuse')).toHaveClass(/is-here/);
});

test('a vmbo level has no subjects; they stay in memory and out of the address', async ({ page }) => {
  await openSchool(page, 'bovenbouw', '#n=vwo&p=ng&x=na&g=arts&l=nl');
  await choice(page, 'gltl').click();
  await expect(page.locator('.extra-box')).toHaveCount(0);
  await expect(page.locator('.path-choices')).toHaveText('vmbo-gl/tl · nog geen richting');
  await expect.poll(() => hash(page)).toBe('#n=gltl&g=arts&l=nl');
  await choice(page, 'vwo').click();
  await expect(box(page, 'natuurkunde')).toBeChecked();
  await expect.poll(() => hash(page)).toBe('#n=vwo&p=ng&x=na&g=arts&l=nl');
});

test('keyboard: each box is a tab stop that Space toggles', async ({ page }, testInfo) => {
  await openSchool(page, 'bovenbouw', '#n=vwo&p=ng&g=electrical-engineer&l=en');
  await expect(page.getByRole('group', { name: 'My extra subjects' })).toBeVisible();
  // Safari's Tab skips buttons by default.
  if (testInfo.project.name === 'webkit') await box(page, 'wiskunde-b').focus();
  else {
    await choice(page, 'ng').focus();
    await page.keyboard.press('Tab');
  }
  await expect(box(page, 'wiskunde-b')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(box(page, 'wiskunde-b')).toBeChecked();
  await box(page, 'natuurkunde').focus();
  await page.keyboard.press('Space');
  await expect(status(page)).toHaveText('✓ This fits!');
  await expect(page.locator('main [aria-live]')).toHaveText('vwo · N&G · 2 extra subjects. This fits!');
  await page.keyboard.press('Space');
  await expect(box(page, 'natuurkunde')).not.toBeChecked();
  await expect.poll(() => hash(page)).toBe('#n=vwo&p=ng&x=wb&g=electrical-engineer&l=en');
});

test('all professions: the five boxes change the cards', async ({ page }) => {
  await openSchool(page, 'bovenbouw', '#n=havo&p=cm&a=1&l=nl');
  const toggle = page.locator('.grades-toggle');
  if (await toggle.isVisible()) await toggle.click();
  await expect(page.locator('.extra-box')).toHaveCount(5);
  const needs = page.locator('.profs [data-id="mechatronica-engineer"] .prof-needs');
  await expect(needs).toHaveText('vakken erbij: (wiskunde A of wiskunde B) en natuurkunde');
  await box(page, 'wiskunde-a').check();
  await expect(page.locator('.grades-change')).toHaveText(/^\+ wiskunde A Nu erbij: .+ en nog 2$/);
  await expect(needs).toHaveText('vak erbij: natuurkunde');
  await box(page, 'wiskunde-a').uncheck();
  await expect(page.locator('.grades-change')).toHaveText(/^wiskunde A eraf Weer onderweg: .+ en nog 2$/);
  await choice(page, 'gltl').click();
  await expect(page.locator('.extra-box')).toHaveCount(0);
});

test('the exact rule in full, with the subjects that have no box', async ({ page }) => {
  await openSchool(page, 'bovenbouw', '#n=havo&p=cm&g=mechatronica-engineer&l=nl');
  await page.locator('.rule summary').click();
  await expect(rule(page)).toHaveText([
    'Dit is de regel vanaf de havo.',
    'Direct met N&T.',
    'Met N&G of E&M: ook natuurkunde, nlt, o&o of PgP-T.',
    'Met C&M: ook (wiskunde A of wiskunde B) en (natuurkunde, nlt, o&o of PgP-T).',
    'Deze pagina heeft geen vakje voor nlt (natuur, leven & technologie), o&o (onderzoek & ontwerpen) en PgP-T (Praktijkgerichte Programma Technologie). Heb je zo’n vak? Dan telt het waar de regel het noemt.',
    'Gecontroleerd met de toelatingsregeling (Ratho) van 1 september 2026, opleiding Mechatronica.',
  ]);
  await openSchool(page, 'bovenbouw', '#n=vwo&p=em&g=arts&l=nl');
  await page.locator('.rule summary').click();
  await expect(rule(page)).toHaveText([
    'Dit is de regel vanaf het vwo.',
    'Zonder extra vak past geen enkel profiel.',
    'Met N&T: ook biologie.',
    'Met N&G: ook natuurkunde.',
    'Met E&M of C&M: een ander profiel nodig.',
    'Is je profiel anders? Laat een toelatingsonderzoek zien dat je de stof kent, dan mag de opleiding je toch toelaten.',
    'Gecontroleerd met de toelatingsregeling (Ratho) van 1 september 2026, opleiding Geneeskunde.',
  ]);
});

test('when to apply: national dates, by kind of study, as plain text', async ({ page }) => {
  await openSchool(page, 'bovenbouw', '#g=arts&l=nl');
  await expect(page.locator('.apply h3')).toHaveText('Aanmelden');
  await expect(page.locator('.apply li')).toHaveText([
    'Voor een bacheloropleiding die in september begint, meld je je uiterlijk 1 mei aan via Studielink.',
    'Sommige opleidingen hebben een beperkt aantal plaatsen en selecteren: daarvoor meld je je uiterlijk 15 januari aan.',
    'Of een opleiding selecteert of een andere datum heeft, staat op de pagina van de opleiding zelf.',
    'Landelijke aanmelddata, gecontroleerd op rijksoverheid.nl in november 2026.',
  ]);
  await expect(page.locator('main a')).toHaveCount(0);
  await openSchool(page, 'bovenbouw', '#g=kok&l=nl');
  await expect(page.locator('.apply li')).toHaveText([
    'Voor het mbo meld je je uiterlijk 1 april aan bij de mbo-school zelf.',
    'Sommige opleidingen stellen extra eisen of hebben een beperkt aantal plaatsen: kijk op de site van de school.',
    'Landelijke aanmelddata, gecontroleerd op rijksoverheid.nl in november 2026.',
  ]);
  for (const [name, id] of [['bovenbouw', 'schoonmaker'], ['onderbouw', 'arts']] as const) {
    await openSchool(page, name, `#g=${id}&l=nl`);
    await expect(page.locator('main.path')).toBeVisible();
    await expect(page.locator('.apply')).toHaveCount(0);
  }
});

test('old links open with their subjects; a reload, a pasted link, garbage and keys of other pages', async ({ page }) => {
  // The addresses the earlier page wrote.
  await openSchool(page, 'bovenbouw', '#n=vwo&p=ng&x=na.wb&l=en');
  await expect(page.locator('.now-choices')).toHaveText('vwo · N&G · 2 extra subjects');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB');
  await expect.poll(() => hash(page)).toBe('#n=vwo&p=ng&x=wb.na&l=en');
  await page.reload();
  await expect(page.locator('.now-choices')).toHaveText('vwo · N&G · 2 extra subjects');
  expect(await hash(page)).toBe('#n=vwo&p=ng&x=wb.na&l=en');

  await pasteLink(page, '#n=havo&p=cm&x=wa&l=ua');
  await expect(page.locator('.now-choices')).toHaveText('havo · C&M · ще 1 предмет');
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');

  await openSchool(page, 'bovenbouw', '#n=mavo&p=zorg&x=zz.na.na.NA&l=nl');
  await expect(page.locator('.now-choices')).toHaveText('havo · nog geen profiel · 1 vak erbij');
  await expect.poll(() => hash(page)).toBe('#n=havo&x=na&l=nl');

  await openSchool(page, 'bovenbouw', '#s=8876677665&g=arts&n=vwo&p=em&x=na.wb&v=1');
  await expect(page.locator('main.path h2')).toHaveText('Doctor');
  await expect.poll(() => hash(page)).toBe('#n=vwo&p=em&x=wb.na&g=arts');
});

test('the language switch changes the texts, and the address keeps the choices', async ({ page }) => {
  await openSchool(page, 'bovenbouw', '#n=vwo&p=ng&x=na&g=electrical-engineer');
  for (const [code, heading, subject, l] of [['NL', 'Mijn extra vakken', 'natuurkunde', 'nl'], ['UA', 'Мої додаткові предмети', 'фізика', 'ua'], ['EN', 'My extra subjects', 'physics', 'en']] as const) {
    await page.getByRole('button', { name: code, exact: true }).click();
    await expect(stop(page, 'subjects').locator('h3')).toHaveText(heading);
    await expect(stop(page, 'subjects').locator('label').last()).toHaveText(subject);
    await expect.poll(() => hash(page)).toBe(`#n=vwo&p=ng&x=na&g=electrical-engineer&l=${l}`);
  }
});

test('"How it works" explains the subjects, the rule and the profiles', async ({ page }) => {
  await openSchool(page, 'bovenbouw', '#l=nl');
  await page.locator('.help-btn').click();
  const about = page.locator('.about-dialog');
  for (const word of ['welke van deze vakken je naast je profiel hebt', 'toelatingsregeling (Ratho) van 1 september 2026', 'Een profiel is', 'Wiskunde A gaat']) {
    await expect(about).toContainText(word);
  }
});
