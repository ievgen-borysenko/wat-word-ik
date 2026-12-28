import { useEffect, useState } from 'preact/hooks';
import { PROFESSIONS } from '../data/professions';
import { FIELDS, GRADE_MAX, GRADE_MIN, type Field, type Lang, type Profession, type SubjectId } from '../engine/types';
import { HTML_LANG, t, tp, type MessageKey } from '../i18n';
import { cardName, subjectName } from './format';
import { openedBy } from './modal';
import { aboutOpen, dismissFromLink, fromLink, gradesRun, lang } from './store';

/*
 * What the two pages for groep 6-8 share, the path to one profession (PathApp.tsx) and all
 * professions as cards (CardsApp.tsx): the − and + buttons, the pips, the words for the
 * steps, the filter by kind of work, the notice for grades from a link and the footer.
 * Their styles are in path.css.
 */

/** "3 steps". */
export const steps = (l: Lang, n: number) => tp(l, 'path.steps', n);

/** The professions in alphabetical order of the names on the cards. */
export function inOrder(l: Lang): Profession[] {
  const collator = new Intl.Collator(HTML_LANG[l], { sensitivity: 'base' });
  return [...PROFESSIONS].sort((a, b) => collator.compare(cardName(a, l), cardName(b, l)));
}

const FIELD_EMOJI: Readonly<Record<Field, string>> = { care: '🩺', technology: '💻', making: '🎨', nature: '🌱', people: '👋' };

/** Buttons that show one kind of work, or all (null). */
export function FieldFilter({ field, setField }: { field: Field | null; setField: (f: Field | null) => void }) {
  const l = lang.value;
  return (
    <div class="pick-fields" role="group" aria-label={t(l, 'path.pick.filter')}>
      <button type="button" class="pick-field" aria-pressed={field === null} onClick={() => setField(null)}>
        {t(l, 'path.pick.all')}
      </button>
      {FIELDS.map((f) => (
        <button key={f} type="button" class="pick-field" aria-pressed={field === f} onClick={() => setField(f)}>
          <span aria-hidden="true">{FIELD_EMOJI[f]}</span> {t(l, `path.field.${f}`)}
        </button>
      ))}
    </div>
  );
}

/**
 * Ten pips: filled up to `have`, still to do up to `need`. On the path they are the grades
 * 1 to 10, with a flag on the grade that is needed; on a card, without a flag, how near
 * the profession is.
 */
export function Pips({ have, need, flag = true }: { have: number; need: number; flag?: boolean }) {
  return (
    <div class="pips" aria-hidden="true">
      {Array.from({ length: GRADE_MAX }, (_, i) => i + 1).map((g) => (
        <span key={g} class={`pip ${g <= have ? 'is-have' : g <= need ? 'is-todo' : ''} ${flag && g === need ? 'is-flag' : ''}`} />
      ))}
    </div>
  );
}

/** − and + around the grade of one subject. */
export function Stepper({ subject, value, onStep }: { subject: SubjectId; value: number; onStep: (by: 1 | -1) => void }) {
  const l = lang.value;
  const name = subjectName(subject, l);
  // aria-disabled, not disabled: a button that switches itself off keeps the keyboard focus.
  const button = (by: 1 | -1, end: number, label: MessageKey, sign: string) => (
    <button
      type="button"
      class={by === 1 ? 'step-btn is-plus' : 'step-btn'}
      aria-label={t(l, label, { subject: name })}
      aria-disabled={value === end}
      onClick={() => {
        if (value !== end) onStep(by);
      }}
    >
      {sign}
    </button>
  );
  return (
    <div class="stepper" role="group" aria-label={name}>
      {button(-1, GRADE_MIN, 'path.less', '−')}
      <strong class="grade">{value}</strong>
      {button(1, GRADE_MAX, 'path.more', '+')}
    </div>
  );
}

/** Screen readers hear what a press did once the presses rest. */
const ANNOUNCE_DELAY_MS = 500;

/** `text` for screen readers only, said when it has stopped changing. */
export function Announce({ text }: { text: string }) {
  const [settled, setSettled] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), ANNOUNCE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <p class="visually-hidden" aria-live="polite">
      {settled}
    </p>
  );
}

/**
 * "These grades came from a link". It stays until the child closes it, also after the
 * first press: the other grades are still the link's, and nothing moves under the finger.
 * Going back to grades from before the link hides it.
 */
export function LinkNotice() {
  const l = lang.value;
  // The run of grades it shows for.
  const [kept, setKept] = useState<number | null>(null);
  const came = fromLink.value;
  const run = gradesRun.value;
  useEffect(() => {
    if (came) setKept(run);
  }, [came, run]);
  if (!came && kept !== run) return null;
  return (
    <aside class="link-notice">
      <p>{t(l, 'path.fromLink')}</p>
      <button
        type="button"
        class="link-notice-close"
        aria-label={t(l, 'fromLink.dismiss')}
        onClick={() => {
          setKept(null);
          dismissFromLink();
          document.getElementById('screen-title')?.focus();
        }}
      >
        ×
      </button>
    </aside>
  );
}

/** The footer: that the numbers are demo data, "How it works" and the privacy line. */
export function PrimaryFooter() {
  const l = lang.value;
  return (
    <footer class="path-footer">
      <p>
        <strong>{t(l, 'app.demoBadge')}</strong>
      </p>
      <button
        type="button"
        class="link-btn"
        aria-haspopup="dialog"
        onClick={(ev) => {
          openedBy(ev);
          aboutOpen.value = true;
        }}
      >
        {t(l, 'about.title')}
      </button>
      <p>{t(l, 'footer.privacy')}</p>
    </footer>
  );
}
