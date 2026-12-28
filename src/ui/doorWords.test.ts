import { describe, expect, it } from 'vitest';
import { PROFESSIONS } from '../data/professions';
import { LANGS, type Lang } from '../engine/types';
import { breakEntries, doorPieces } from './doorWords';
import { cardName, shortName } from './format';

const LONG = 9;
/** Every name shown in small places: under a door and on a card of the path page. */
const shownNames = (lang: Lang) => PROFESSIONS.flatMap((p) => [shortName(p, lang), cardName(p, lang)]);
const letters = (w: string) => [...w].length;

describe('break points of the words under a door and on a card', () => {
  for (const lang of LANGS) {
    const words = new Set(shownNames(lang).flatMap((name) => name.match(/\p{L}+/gu) ?? []));

    it(`${lang}: every word of ${LONG} letters or more has its break points`, () => {
      const missing = [...words].filter((w) => letters(w) >= LONG && doorPieces(w, lang).length < 2);
      expect(missing, 'add these to BREAKS in src/ui/doorWords.ts').toEqual([]);
    });

    it(`${lang}: every entry is a word of a name, cut into pieces of three to ten letters`, () => {
      for (const entry of breakEntries(lang)) {
        expect(words.has(entry.replaceAll('|', '')), `${entry} is in no door name`).toBe(true);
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
    expect(doorPieces('Verpleegkundige', 'nl')).toEqual(['Verpleeg', 'kundige']);
    expect(doorPieces('App-ontwikkelaar', 'nl')).toEqual(['App-ontwik', 'kelaar']);
    expect(doorPieces('Інженер-робототехнік', 'ua')).toEqual(['Інженер-робото', 'технік']);
    expect(doorPieces('Kassamedewerker', 'nl')).toEqual(['Kassa', 'medewerker']);
    expect(doorPieces('Construction engineer', 'en')).toEqual(['Con', 'struc', 'tion engineer']);
    expect(doorPieces('Kapper', 'nl')).toEqual(['Kapper']);
    // A word that only contains a listed word is left alone.
    expect(doorPieces('Verpleegkundigen', 'nl')).toEqual(['Verpleegkundigen']);
    for (const lang of LANGS) for (const name of shownNames(lang)) expect(doorPieces(name, lang).join('')).toBe(name);
  });
});
