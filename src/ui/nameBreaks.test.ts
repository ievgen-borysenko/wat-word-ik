import { describe, expect, it } from 'vitest';
import { PROFESSIONS } from '../data/professions';
import { LANGS, type Lang } from '../engine/types';
import { breakEntries, namePieces } from './nameBreaks';
import { cardName, shortName } from './format';

const LONG = 9;
/** Every name shown in small places: under a door and on a card. */
const shownNames = (lang: Lang) => PROFESSIONS.flatMap((p) => [shortName(p, lang), cardName(p, lang)]);
const letters = (w: string) => [...w].length;

describe('break points of the words under a door and on a card', () => {
  for (const lang of LANGS) {
    const words = new Set(shownNames(lang).flatMap((name) => name.match(/\p{L}+/gu) ?? []));

    it(`${lang}: every word of ${LONG} letters or more has its break points`, () => {
      const missing = [...words].filter((w) => letters(w) >= LONG && namePieces(w, lang).length < 2);
      expect(missing, 'add these to BREAKS in src/ui/nameBreaks.ts').toEqual([]);
    });

    it(`${lang}: every entry is a word of a name, cut into pieces of three to ten letters`, () => {
      for (const entry of breakEntries(lang)) {
        expect(words.has(entry.replaceAll('|', '')), `${entry} is in no name`).toBe(true);
        const pieces = entry.split('|');
        expect(pieces.length, entry).toBeGreaterThan(1);
        for (const piece of pieces) {
          expect(letters(piece), `${entry}: "${piece}"`).toBeGreaterThanOrEqual(3);
          expect(letters(piece), `${entry}: "${piece}"`).toBeLessThanOrEqual(10);
        }
      }
    });
  }

  it('cuts whole words only, and the pieces give the name back', () => {
    expect(namePieces('Verpleegkundige', 'nl')).toEqual(['Verpleeg', 'kundige']);
    expect(namePieces('App-ontwikkelaar', 'nl')).toEqual(['App-ontwik', 'kelaar']);
    expect(namePieces('Інженер-робототехнік', 'ua')).toEqual(['Інженер-робото', 'технік']);
    expect(namePieces('Kassamedewerker', 'nl')).toEqual(['Kassa', 'medewerker']);
    expect(namePieces('Construction engineer', 'en')).toEqual(['Con', 'struc', 'tion engineer']);
    expect(namePieces('Kapper', 'nl')).toEqual(['Kapper']);
    // A word that only contains a listed word is left alone.
    expect(namePieces('Verpleegkundigen', 'nl')).toEqual(['Verpleegkundigen']);
    for (const lang of LANGS) for (const name of shownNames(lang)) expect(namePieces(name, lang).join('')).toBe(name);
  });
});
