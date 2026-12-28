import { SUBJECTS } from '../data/subjects';
import type { Lang, Level, Profession, SubjectId } from '../engine/types';
import { t } from '../i18n';

const SUBJECT_BY_ID = new Map(SUBJECTS.map((s) => [s.id, s]));

export function subjectName(id: SubjectId, lang: Lang, short = true): string {
  const s = SUBJECT_BY_ID.get(id);
  if (!s) return id;
  return (short && s.short ? s.short : s.name)[lang];
}

export function subjectEmoji(id: SubjectId): string {
  return SUBJECT_BY_ID.get(id)?.emoji ?? '';
}

export function shortName(p: Profession, lang: Lang): string {
  return (p.short ?? p.name)[lang];
}

/**
 * Two professions of one ladder whose short names are an abbreviation or, without the
 * level behind them, the same as each other's: the pages for groep 6-8 show their full names.
 */
const FULL_NAME_IDS: ReadonlySet<string> = new Set(['elektrotechnisch-ingenieur', 'electrical-engineer']);

/** The name of a profession on the pages for groep 6-8. */
export function cardName(p: Profession, lang: Lang): string {
  return FULL_NAME_IDS.has(p.id) ? p.name[lang] : shortName(p, lang);
}

/** What somebody in this profession does: the first clause of its description, as a sentence. */
export function whatTheyDo(p: Profession, lang: Lang): string {
  const [first = ''] = p.about[lang].split(';');
  return first.endsWith('.') ? first : `${first}.`;
}

export function floorLabel(level: Level, lang: Lang): string {
  return t(lang, `floor.${level}.label`);
}

export function floorAbout(level: Level, lang: Lang): string {
  return t(lang, `floor.${level}.about`);
}

export function euros(pay: number): string {
  return '€'.repeat(pay);
}
