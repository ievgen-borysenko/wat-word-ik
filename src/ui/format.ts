import { SUBJECTS } from '../data/subjects';
import { gapsOf, type Gap } from '../engine/hints';
import type { Evaluation } from '../engine/scoring';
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
 * level behind them, the same as each other's: the path page shows their full names.
 */
const FULL_NAME_IDS: ReadonlySet<string> = new Set(['elektrotechnisch-ingenieur', 'electrical-engineer']);

/** The name of a profession on the path page. */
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

/** "Maths +2, Physics +1" for the goal banner. */
export function gapList(gaps: readonly Gap[], lang: Lang): string {
  return gaps.map((g) => t(lang, 'goal.subject', { subject: subjectName(g.subject, lang), n: g.points })).join(', ');
}

export function euros(pay: number): string {
  return '€'.repeat(pay);
}

/** "Goal: X. Missing: maths +2" or "Goal: X - open!" */
export function goalText(p: Profession, e: Evaluation, lang: Lang): string {
  const name = shortName(p, lang);
  return e.open
    ? t(lang, 'goal.open', { name })
    : t(lang, 'goal.missing', { name, list: gapList(gapsOf(e), lang) });
}
