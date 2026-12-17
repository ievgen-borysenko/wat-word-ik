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

export function floorLabel(level: Level, lang: Lang): string {
  return t(lang, `floor.${level}.label`);
}

export function floorAbout(level: Level, lang: Lang): string {
  return t(lang, `floor.${level}.about`);
}

/**
 * "Maths +2, any subjects +9" for the goal banner. The last item is the slider points the
 * average still lacks once the subject gaps are closed: they may go on any slider below 10,
 * the subjects named before it included.
 */
export function gapList(gaps: readonly Gap[], lang: Lang): string {
  return gaps
    .map((g) =>
      g.kind === 'subject'
        ? t(lang, 'goal.subject', { subject: subjectName(g.subject, lang), n: g.points })
        : t(lang, 'goal.average', { n: g.points }),
    )
    .join(', ');
}

export function euros(pay: number): string {
  return '€'.repeat(pay);
}

/** Format an average like 6.4 with the decimal mark of the language. */
export function decimal(v: number, lang: Lang): string {
  const s = (Math.round(v * 10) / 10).toFixed(1);
  return lang === 'en' ? s : s.replace('.', ',');
}

/** "Goal: X. Missing: maths +2" or "Goal: X - open!" */
export function goalText(p: Profession, e: Evaluation, lang: Lang): string {
  const name = shortName(p, lang);
  return e.state === 'open'
    ? t(lang, 'goal.open', { name })
    : t(lang, 'goal.missing', { name, list: gapList(gapsOf(e), lang) });
}
