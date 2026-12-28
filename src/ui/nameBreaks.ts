import type { Lang } from '../engine/types';

/**
 * Where a long word in the name of a profession may break, at a compound or syllable
 * border ("|"): under a door of the school pages and on the cards of the pages for groep
 * 6-8. The browser breaks there, with a visible hyphen, only when the whole word does not
 * fit; it never breaks a word anywhere else. The break is drawn by CSS (ProfessionName.tsx:
 * an empty span whose ::before is a soft hyphen), so the page's text, the accessible names,
 * sorting and search all keep the plain words. Every word of nine letters or more in a
 * name has its breaks here (nameBreaks.test.ts), so a new profession with a long word
 * fails the tests until it gets them. One break per word where a compound allows it; each
 * piece has three to ten letters.
 */
const BREAKS: Readonly<Record<Lang, readonly string[]>> = {
  nl: [
    'Elektro|technisch',
    'Kassa|medewerker',
    'Verpleeg|kundige',
    'Elektro|monteur',
    'Weten|schapper',
    'Politie|agent',
    'ontwik|kelaar',
    'Schoon|maker',
    'Order|picker',
    'Verzor|gende',
    'Auto|monteur',
    'Meubel|maker',
    'Bouw|kundige',
    'Keuken|hulp',
    'Journa|list',
    'Archeo|loog',
    'Elec|trical',
    'Dieren|arts',
    'Timmer|man',
    'Chauf|feur',
    'Techni|cus',
    'vorm|gever',
    'inge|nieur',
    'Archi|tect',
    'Apo|theker',
  ],
  en: [
    'Archaeo|logist',
    'Con|struc|tion',
    'Electri|cian',
    'Hair|dresser',
    'Elec|trical',
    'techni|cian',
    'Journa|list',
    'Pharma|cist',
    'assis|tant',
    'Carpen|ter',
    'Furni|ture',
    'devel|oper',
    'Scien|tist',
    'Archi|tect',
  ],
  ua: [
    'Комплек|тувальник',
    'Електро|монтажник',
    'Приби|ральник',
    'Догля|дальник',
    'Полі|цейський',
    'робото|технік',
    'Гейм|дизайнер',
    'Авто|механік',
    'засто|сунків',
    'буді|вельник',
    'ванта|жівки',
    'програ|міст',
    'Архі|тектор',
    'Мед|сестра',
    'Гра|фічний',
    'Роз|робник',
    'Жур|наліст',
    'Нау|ковець',
    'Фарма|цевт',
    'Вете|ринар',
  ],
};

const BY_WORD: Readonly<Record<Lang, ReadonlyMap<string, readonly string[]>>> = {
  nl: index(BREAKS.nl),
  en: index(BREAKS.en),
  ua: index(BREAKS.ua),
};

function index(entries: readonly string[]): ReadonlyMap<string, readonly string[]> {
  return new Map(entries.map((e) => [e.replaceAll('|', ''), e.split('|')]));
}

/** The break points of a language, as written above: for the tests. */
export function breakEntries(lang: Lang): readonly string[] {
  return BREAKS[lang];
}

/**
 * `name` cut at the break points of its long words: "Verpleegkundige" gives
 * ["Verpleeg", "kundige"]. Joined, the pieces are the name again.
 */
export function namePieces(name: string, lang: Lang): string[] {
  const words = BY_WORD[lang];
  const pieces = [''];
  let at = 0;
  for (const m of name.matchAll(/\p{L}+/gu)) {
    const parts = words.get(m[0]);
    if (!parts) continue;
    pieces[pieces.length - 1] += name.slice(at, m.index) + parts[0];
    pieces.push(...parts.slice(1));
    at = m.index + m[0].length;
  }
  pieces[pieces.length - 1] += name.slice(at);
  return pieces;
}
