import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { PROFESSIONS } from '../data/professions';
import { FIELDS, GRADE_MAX, GRADE_MIN, type Field, type Lang, type Profession, type SubjectId } from '../engine/types';
import { HTML_LANG, t, tp, type MessageKey } from '../i18n';
import { cardName, subjectName } from './format';
import { openedBy } from './modal';
import { PageLink } from './PageNav';
import { ProfessionName } from './ProfessionName';
import { aboutOpen, dismissFromLink, goal, lang, linkNotice } from './store';

/*
 * What the pages share: the cards to choose a profession and the filter by kind of work,
 * the cards of all professions with their groups and the sheet with the child's choices,
 * the − and + buttons, the pips, the words for the steps, the notice for grades from a link
 * and the footer. Their styles are in path.css and cards.css.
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
 * The first screen: choose a profession. `now` stands before the cards and leads to all
 * professions: after 36 of them nobody would find it.
 */
export function Picker({
  field,
  setField,
  now,
  onPick,
}: {
  field: Field | null;
  setField: (f: Field | null) => void;
  now: ComponentChildren;
  onPick: (id: string) => void;
}) {
  const l = lang.value;
  return (
    <main class="pick">
      <h2 id="screen-title" tabIndex={-1}>
        {t(l, 'path.pick.title')}
      </h2>
      <p class="pick-sub">{t(l, 'path.pick.sub')}</p>
      {now}
      <FieldFilter field={field} setField={setField} />
      <ul class="jobs">
        {inOrder(l)
          .filter((p) => field === null || p.field === field)
          .map((p) => (
            <li key={p.id}>
              <button type="button" class="job" data-id={p.id} onClick={() => onPick(p.id)}>
                <span class="job-emoji" aria-hidden="true">
                  {p.emoji}
                </span>
                <ProfessionName name={cardName(p, l)} lang={l} cls="job-name" />
              </button>
            </li>
          ))}
      </ul>
    </main>
  );
}

/** The top of a way: back to the cards, and the profession with what somebody in it does. */
export function WayHead({ p, about, onBack }: { p: Profession; about: string; onBack: () => void }) {
  const l = lang.value;
  return (
    <>
      <button type="button" class="back" onClick={onBack}>
        <span aria-hidden="true">‹</span> {t(l, 'path.back')}
      </button>
      <div class="path-goal">
        <span class="path-emoji" aria-hidden="true">
          {p.emoji}
        </span>
        <div>
          <h2 id="screen-title" tabIndex={-1}>
            <ProfessionName name={cardName(p, l)} lang={l} cls="path-name" />
          </h2>
          <p>{about}</p>
        </div>
      </div>
    </>
  );
}

/**
 * When the screen changes: a new way starts at its top, and the cards come back where the
 * child left them, with the focus on the card it came from. `id` is the profession of the
 * way, or null on the screen with cards named `list`. Nothing on the first render.
 */
export function useScreenChange(id: string | null, list = 'pick'): void {
  const screen = id === null ? list : `way ${id}`;
  const prev = useRef({ screen, id });
  const tops = useRef(new Map<string, number>());
  // The position of the cards, kept while they are on screen.
  useEffect(() => {
    if (id !== null) return;
    const remember = () => {
      // Not the scroll to the top of a screen that has just replaced this one.
      if (prev.current.screen === screen) tops.current.set(screen, window.scrollY);
    };
    window.addEventListener('scroll', remember, { passive: true });
    // A click right after a scroll comes before the scroll event, and may leave this screen.
    window.addEventListener('click', remember, true);
    return () => {
      window.removeEventListener('scroll', remember);
      window.removeEventListener('click', remember, true);
    };
  }, [screen]);
  useLayoutEffect(() => {
    if (prev.current.screen === screen) return;
    const from = prev.current.id;
    prev.current = { screen, id };
    window.scrollTo({ top: id === null ? (tops.current.get(screen) ?? 0) : 0, behavior: 'instant' });
    const card = id === null && from !== null ? document.querySelector<HTMLElement>(`.job[data-id="${from}"], [data-id="${from}"] > .prof`) : null;
    (card ?? document.getElementById('screen-title'))?.focus({ preventScroll: true });
  }, [screen]);
}

/**
 * Ten pips: filled up to `have`, still to do up to `need`. On the path they are the grades
 * 1 to 10, with a flag on the grade that is needed; on a card, without a flag, how near
 * the profession is.
 */
export function Pips({ have, need, flag = true }: { have: number; need: number; flag?: boolean }) {
  return (
    <span class="pips" aria-hidden="true">
      {Array.from({ length: GRADE_MAX }, (_, i) => i + 1).map((g) => (
        <span key={g} class={`pip ${g <= have ? 'is-have' : g <= need ? 'is-todo' : ''} ${flag && g === need ? 'is-flag' : ''}`} />
      ))}
    </span>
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

// ── all professions ────────────────────────────────────────────────────────

/** One profession on the pages with all of them. */
export interface ProfCard {
  readonly p: Profession;
  /** The steps left: 0 is possible now. */
  readonly left: number;
  /** Possible since the last press. */
  readonly fresh: boolean;
}

/**
 * A card: the profession, how far it is (`state`) and what it asks (`needs`), with a bar
 * in between where there is one. It leads to the way of its profession: `to` is the
 * fragment for a link to the first page, or what a press does on the same page.
 */
export function Card({
  card: { p, left, fresh },
  bar,
  state,
  needs,
  to,
}: {
  card: ProfCard;
  bar?: ComponentChildren;
  state: string;
  needs: string;
  to: string | (() => void);
}) {
  const l = lang.value;
  const cls = `prof ${left === 0 ? 'is-now' : ''} ${fresh ? 'is-fresh' : ''}`;
  const body = (
    <>
      <span class="prof-emoji" aria-hidden="true">
        {p.emoji}
      </span>
      <span class="prof-text">
        <span class="prof-head">
          <ProfessionName name={cardName(p, l)} lang={l} cls="prof-name" />
          {fresh && <strong class="prof-new">{t(l, 'path.also.new')}</strong>}
          {goal.value === p.id && <span class="prof-mine">{t(l, 'nav.mine')}</span>}
        </span>{' '}
        {bar}
        <span class="prof-left">{left === 0 ? `✓ ${state}` : state}</span> <span class="prof-needs">{needs}</span>
      </span>
    </>
  );
  return (
    <li data-id={p.id}>
      {typeof to === 'string' ? (
        <PageLink to="index" fragment={to} cls={cls}>
          {body}
        </PageLink>
      ) : (
        <button type="button" class={cls} onClick={to}>
          {body}
        </button>
      )}
    </li>
  );
}

/** Two groups: possible now (what the last press made possible first), then the rest, the shortest way first. */
export function CardGroups({
  field,
  now,
  of,
  children,
}: {
  field: Field | null;
  /** The heading over what is possible now. */
  now: MessageKey;
  of: (p: Profession) => Omit<ProfCard, 'p'>;
  children: (card: ProfCard) => ComponentChildren;
}) {
  const l = lang.value;
  const all = inOrder(l)
    .filter((p) => field === null || p.field === field)
    .map((p): ProfCard => ({ p, ...of(p) }));
  const groups = [
    { key: 'now', title: now, list: all.filter((c) => c.left === 0).sort((a, b) => Number(b.fresh) - Number(a.fresh)) },
    { key: 'way', title: 'cards.onTheWay', list: all.filter((c) => c.left > 0).sort((a, b) => a.left - b.left) },
  ] as const;
  return (
    <div id="cards" class="groups">
      {groups.map(
        ({ key, title, list }) =>
          list.length > 0 && (
            <section key={key} aria-labelledby={`group-${key}`}>
              <h3 id={`group-${key}`}>
                {t(l, title)} <span class="group-count">{list.length}</span>
              </h3>
              <ul class="profs">{list.map(children)}</ul>
            </section>
          ),
      )}
    </div>
  );
}

/** How many professions a line names before "and N more"; one more than this still shows whole. */
const FEW = 2;

/** The names of professions in a line: all of them, or with `few` the first ones and how many more. */
export function namesText(list: readonly Profession[], l: Lang, few: boolean): string {
  const names = (some: readonly Profession[]) => some.map((p) => cardName(p, l)).join(', ');
  return !few || list.length <= FEW + 1 ? names(list) : t(l, 'cards.andMore', { list: names(list.slice(0, FEW)), n: list.length - FEW });
}

/**
 * The child's choices: the ten grades, or the level and the profile. On a phone a bar at
 * the bottom of the screen that opens to a sheet, on a wide screen a column beside the
 * cards (cards.css). At its top, always in view: how many professions are possible now, and
 * under it what the last press did.
 */
export function Sheet({
  title,
  count,
  gain,
  spoken,
  change,
  children,
}: {
  title: string;
  count: string;
  /** The last press made something possible. */
  gain: boolean;
  /** What screen readers hear of the last press. */
  spoken: string;
  change: ComponentChildren;
  children: ComponentChildren;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  // The page keeps room for the sheet under its last card, and never scrolls the focus under it.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = new ResizeObserver(() => document.documentElement.style.setProperty('--sheet', `${el.offsetHeight}px`));
    measure.observe(el);
    return () => {
      measure.disconnect();
      document.documentElement.style.removeProperty('--sheet');
    };
  }, []);

  // The open sheet leaves the top of a phone free: the cards belong there, not the header.
  useLayoutEffect(() => {
    const cards = document.getElementById('cards');
    if (open && cards && cards.getBoundingClientRect().top > 0) cards.scrollIntoView({ behavior: 'instant' });
  }, [open]);

  return (
    <section class="grades" aria-labelledby="grades-title" ref={ref}>
      <div class="grades-top">
        <p class="grades-count">{count}</p>
        <h3 id="grades-title">
          <span class="grades-word">{title}</span>
          <button type="button" class="grades-toggle" aria-expanded={open} aria-controls="grades-body" onClick={() => setOpen(!open)}>
            {title} <span aria-hidden="true">{open ? '▾' : '▴'}</span>
          </button>
        </h3>
      </div>
      <Announce text={spoken} />
      <div id="grades-body" class="grades-body" hidden={!open}>
        <p class={`grades-change ${gain ? 'is-gain' : ''}`}>{change}</p>
        {children}
      </div>
    </section>
  );
}

// ── on every page ──────────────────────────────────────────────────────────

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

/** "These grades came from a link", until the child closes it. */
export function LinkNotice() {
  const l = lang.value;
  if (!linkNotice.value) return null;
  return (
    <aside class="link-notice">
      <p>{t(l, 'path.fromLink')}</p>
      <button
        type="button"
        class="link-notice-close"
        aria-label={t(l, 'fromLink.dismiss')}
        onClick={() => {
          dismissFromLink();
          document.getElementById('screen-title')?.focus();
        }}
      >
        ×
      </button>
    </aside>
  );
}

/** The footer: "How it works" and the privacy line; with `demo`, first that the numbers are demo data. */
export function PageFooter({ demo = false, privacy }: { demo?: boolean; privacy: MessageKey }) {
  const l = lang.value;
  return (
    <footer class="path-footer">
      {demo && (
        <p>
          <strong>{t(l, 'app.demoBadge')}</strong>
        </p>
      )}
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
      <p>{t(l, privacy)}</p>
    </footer>
  );
}
