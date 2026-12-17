import { computed } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { PROFESSIONS, PROFESSION_BY_ID } from '../data/professions';
import { doorCounts, doorOf, groupByField, nextStep, type DoorView } from '../engine/doors';
import type { Evaluation } from '../engine/scoring';
import type { Lang, Profession } from '../engine/types';
import { HTML_LANG, t, tp } from '../i18n';
import { DoorBadge, DoorLegend, DoorName, useSwing } from './DoorParts';
import { goalText, shortName, subjectEmoji, subjectName } from './format';
import { openedBy } from './modal';
import type { CardWords } from './ProfessionCard';
import { FromLinkNotice } from './SlidersPanel';
import { evaluations, fromLink, goal, lang, selected, sliders } from './store';

/** Screen readers hear the counts once the sliders rest, not on every step of a drag. */
const ANNOUNCE_DELAY_MS = 800;

const doorViews = computed<ReadonlyMap<string, DoorView>>(
  () => new Map([...evaluations.value].map(([id, e]) => [id, doorOf(e)])),
);
const counts = computed(() => doorCounts(doorViews.value.values()));
const step = computed(() => nextStep(PROFESSIONS, sliders.value));

/** "+1 Maths" or "+1 in any subject": the step an ajar door shows. */
function keyText(view: DoorView, l: Lang): string {
  if (!view.key) return '';
  return view.key.kind === 'subject'
    ? t(l, 'doors.key.subject', { subject: subjectName(view.key.subject, l) })
    : t(l, 'doors.key.any');
}

/** The door's state in words: "open", "almost open: +1 Maths", "not open yet". */
export function doorStateText(view: DoorView, l: Lang): string {
  const word = t(l, `doors.state.${view.state}`);
  return view.state === 'ajar' ? `${word}: ${keyText(view, l)}` : word;
}

/** The card in the doors view speaks of doors too; level and pay stay on it as facts. */
export const DOOR_WORDS: CardWords = {
  pill: (e, l) => {
    const view = doorOf(e);
    return { cls: `is-${view.state}`, mark: view.state === 'open' ? '✓ ' : '', text: doorStateText(view, l) };
  },
  rung: (e, l) => {
    const view: DoorView = e ? doorOf(e) : { state: 'closed', key: null };
    return { cls: `is-${view.state}`, mark: '', text: doorStateText(view, l) };
  },
};

function Door({ p, e }: { p: Profession; e: Evaluation }) {
  const l = lang.value;
  const view = doorOf(e);
  const swing = useSwing(view.state);
  const isGoal = goal.value === p.id;
  const visible = shortName(p, l);
  const full = p.name[l];
  const state = doorStateText(view, l);
  // The accessible name starts with the visible words in their order (WCAG 2.5.3): the
  // name and the state. Then the full name, when the door shows a shorter one.
  let aria = t(l, 'doors.aria', { name: visible, state });
  if (full !== visible) aria += `. ${full}`;
  if (isGoal) aria += `, ${t(l, 'tile.goal')}`;
  const step = view.key?.kind === 'subject' ? `+1${subjectEmoji(view.key.subject)}` : '+1';

  return (
    <button
      type="button"
      class={`door is-${view.state} ${isGoal ? 'is-goal' : ''} ${swing.cls}`}
      data-id={p.id}
      aria-label={aria}
      title={full}
      aria-haspopup="dialog"
      onAnimationEnd={swing.onAnimationEnd}
      onClick={(ev) => {
        openedBy(ev);
        selected.value = p.id;
      }}
    >
      <span class="door-shape" aria-hidden="true">
        <span class="door-frame">
          <span class="door-leaf" />
          <span class="door-emoji">{p.emoji}</span>
        </span>
        <DoorBadge state={view.state} step={step} />
        {isGoal && <span class="door-goal">⚑</span>}
      </span>
      <DoorName name={visible} lang={l} />{' '}
      <span class="door-state">
        <span class="door-word">{t(l, `doors.state.${view.state}`)}</span>
        {view.state === 'ajar' && (
          <>
            {' '}
            <span class="door-key">{keyText(view, l)}</span>
          </>
        )}
      </span>
    </button>
  );
}

/** The legend above the street: three small doors with the doors view's words. */
export function StreetLegend() {
  const l = lang.value;
  return (
    <DoorLegend
      words={{ open: t(l, 'doors.state.open'), ajar: t(l, 'doors.state.ajar'), closed: t(l, 'doors.state.closed') }}
    />
  );
}

export function Street() {
  const l = lang.value;
  const evals = evaluations.value;
  const views = doorViews.value;
  const groups = groupByField(PROFESSIONS, (p) => shortName(p, l), HTML_LANG[l]);
  return (
    <section class="street" aria-labelledby="street-title">
      <h2 id="street-title" class="visually-hidden">
        {t(l, 'doors.title')}
      </h2>
      {groups.map((g) => {
        const open = g.professions.filter((p) => views.get(p.id)?.state === 'open').length;
        const headingId = `field-${g.field}`;
        return (
          <section key={g.field} class={`block field-${g.field}`} aria-labelledby={headingId}>
            <header class="block-head">
              <h3 id={headingId}>{t(l, `field.${g.field}`)}</h3>
              <p class="block-count">{t(l, 'doors.groupCount', { open, total: g.professions.length })}</p>
            </header>
            <div class="doors">
              {g.professions.map((p) => {
                const e = evals.get(p.id);
                return e ? <Door key={p.id} p={p} e={e} /> : null;
              })}
            </div>
          </section>
        );
      })}
    </section>
  );
}

/** The step line: the one +1 that opens the most doors, else the next door, else a plain fact. */
function stepText(l: Lang): string {
  const s = step.value;
  if (s.kind === 'plusOne') return tp(l, 'doors.stepOpens', s.opens, { subject: subjectName(s.subject, l) });
  if (s.kind === 'next') return tp(l, 'doors.next', s.points, { name: shortName(s.profession, l) });
  return t(l, 'doors.allOpenStep');
}

/**
 * The widest labels the change can have in a language: both signs, with a two-digit
 * count in every plural form (21 one, 22 few, 25 many, 36 the most doors there are).
 * Laid invisibly in one cell, they give the change's slot its width in the font that
 * is really on screen, so the change never covers the counter and nothing moves when it shows.
 */
function deltaSizes(l: Lang): string[] {
  const out = new Set<string>();
  for (const sign of ['+', '-']) for (const n of [1, 21, 22, 25, 36]) out.add(tp(l, 'doors.delta', n, { sign }));
  return [...out];
}

/** How long the counter shows the change after the last door that opened or closed. */
const DELTA_MS = 1600;

/** The ids of the open doors, sorted and joined: one string, so an effect sees each change. */
const openKey = computed(() =>
  [...doorViews.value]
    .filter(([, v]) => v.state === 'open')
    .map(([id]) => id)
    .sort()
    .join(' '),
);

interface DoorChange {
  /** Open doors now minus open doors when the run began. */
  readonly delta: number;
  readonly opened: readonly string[];
  readonly closed: readonly string[];
}

const NO_CHANGE: DoorChange = { delta: 0, opened: [], closed: [] };

/**
 * The doors that opened and closed since a run of changes began (a drag, a preset),
 * shown until the doors rest for DELTA_MS; nothing when there is nothing to show.
 * Nothing on the first render: a page that opens has no change to show.
 */
function useDoorChange(key: string): DoorChange {
  const prev = useRef(key);
  const base = useRef<string | null>(null);
  const [change, setChange] = useState<DoorChange>(NO_CHANGE);
  useEffect(() => {
    if (prev.current === key) return;
    if (base.current === null) base.current = prev.current;
    prev.current = key;
    const was = new Set(base.current.split(' ').filter(Boolean));
    const now = new Set(key.split(' ').filter(Boolean));
    const opened = [...now].filter((id) => !was.has(id));
    const closed = [...was].filter((id) => !now.has(id));
    setChange({ delta: now.size - was.size, opened, closed });
    const timer = setTimeout(() => {
      base.current = null;
      setChange(NO_CHANGE);
    }, DELTA_MS);
    return () => clearTimeout(timer);
  }, [key]);
  return change;
}

/** At most two door names, in alphabetical order of the page's language, then how many more. */
function nameList(l: Lang, ids: readonly string[]): string {
  const names = ids
    .map((id) => PROFESSION_BY_ID.get(id))
    .filter((p): p is Profession => p !== undefined)
    .map((p) => shortName(p, l))
    .sort((a, b) => a.localeCompare(b, HTML_LANG[l]));
  const list = names.slice(0, 2).join(', ');
  return names.length > 2 ? t(l, 'doors.andMore', { list, n: names.length - 2 }) : list;
}

/** Which doors just opened or closed: "Now open: Lab technician", for the moment the counter shows the change. */
function changeText(l: Lang, c: DoorChange): string {
  const parts: string[] = [];
  if (c.opened.length > 0) parts.push(t(l, 'doors.nowOpen', { list: nameList(l, c.opened) }));
  if (c.closed.length > 0) parts.push(t(l, 'doors.nowShut', { list: nameList(l, c.closed) }));
  return parts.join(' · ');
}

/**
 * The change's names, laid over the line it sits in (the step line, or on phones with a
 * goal the goal line), so nothing below moves; the line's own words come back after it.
 * Hidden from screen readers: the counter's live region says the new state once it settles.
 */
function ChangeNames({ text, shut }: { text: string; shut: boolean }) {
  return text === '' ? null : (
    <span class={`door-change ${shut ? 'is-shut' : ''}`} aria-hidden="true">
      {text}
    </span>
  );
}

export function DoorsSummary() {
  const l = lang.value;
  const c = counts.value;
  const g = goal.value ? PROFESSION_BY_ID.get(goal.value) : undefined;
  const ge = g ? evaluations.value.get(g.id) : undefined;
  const text =
    c.open === c.total
      ? t(l, 'doors.allOpen', { total: c.total })
      : c.ajar === 0
        ? tp(l, 'doors.open', c.open)
        : `${tp(l, 'doors.open', c.open)} · ${tp(l, 'doors.almost', c.ajar)}`;
  const next = stepText(l);
  const change = useDoorChange(openKey.value);
  const delta = change.delta;
  const names = changeText(l, change);
  const onlyShut = change.opened.length === 0;

  // aria-live is debounced: a live region on the visible line would speak on every slider step.
  const spoken = `${text}. ${next}`;
  const [settled, setSettled] = useState(spoken);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(spoken), ANNOUNCE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [spoken]);

  return (
    <div class={`summary doors-summary ${g ? 'has-goal' : ''} ${fromLink.value ? 'has-link' : ''}`}>
      {/* The legend shares the counter's line where there is room, so it costs no height of its own. */}
      <div class="summary-top">
        <p class="summary-counts" aria-hidden="true">
          <span class="counts-text">{text}</span>{' '}
          <span class="count-slot">
            {deltaSizes(l).map((s) => (
              <span key={s} class="count-size">
                {s}
              </span>
            ))}
            {delta !== 0 && (
              <span key={delta > 0 ? 'up' : 'down'} class={`count-delta ${delta > 0 ? 'is-up' : 'is-down'}`}>
                {tp(l, 'doors.delta', Math.abs(delta), { sign: delta > 0 ? '+' : '-' })}
              </span>
            )}
          </span>
        </p>
        <StreetLegend />
      </div>
      <p class="visually-hidden" aria-live="polite">
        {settled}
      </p>
      <p class={`headline door-step ${names ? 'has-change' : ''}`} aria-hidden="true">
        <span class="line-words">{next}</span>
        <ChangeNames text={names} shut={onlyShut} />
      </p>
      <FromLinkNotice place="summary" />
      {g && ge && (
        <button
          type="button"
          class={`summary-goal ${ge.state === 'open' ? 'is-open' : ''} ${names ? 'has-change' : ''}`}
          onClick={(ev) => {
            openedBy(ev);
            selected.value = g.id;
          }}
        >
          <span class="line-words">{goalText(g, ge, l)}</span>
          <ChangeNames text={names} shut={onlyShut} />
        </button>
      )}
    </div>
  );
}
