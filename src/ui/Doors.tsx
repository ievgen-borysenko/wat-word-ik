import { computed } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { PROFESSIONS, PROFESSION_BY_ID } from '../data/professions';
import { doorCounts, doorOf, groupByField, nextStep, type DoorView } from '../engine/doors';
import type { Evaluation } from '../engine/scoring';
import type { Lang, Profession } from '../engine/types';
import { HTML_LANG, t, tp } from '../i18n';
import { DoorBadge, DoorLegend, useSwing } from './DoorParts';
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
      <span class="door-name">{visible}</span>{' '}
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

/**
 * The change in open doors since a run of changes began (a drag, a preset), shown next
 * to the counter until the doors rest for DELTA_MS; 0 when there is nothing to show.
 * Nothing on the first render: a page that opens has no change to show.
 */
function useOpenDelta(open: number): number {
  const prev = useRef(open);
  const base = useRef<number | null>(null);
  const [delta, setDelta] = useState(0);
  useEffect(() => {
    if (prev.current === open) return;
    if (base.current === null) base.current = prev.current;
    prev.current = open;
    setDelta(open - base.current);
    const timer = setTimeout(() => {
      base.current = null;
      setDelta(0);
    }, DELTA_MS);
    return () => clearTimeout(timer);
  }, [open]);
  return delta;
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
  const delta = useOpenDelta(c.open);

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
      <p class="headline door-step" aria-hidden="true">
        {next}
      </p>
      <FromLinkNotice place="summary" />
      {g && ge && (
        <button
          type="button"
          class={`summary-goal ${ge.state === 'open' ? 'is-open' : ''}`}
          onClick={(ev) => {
            openedBy(ev);
            selected.value = g.id;
          }}
        >
          {goalText(g, ge, l)}
        </button>
      )}
    </div>
  );
}
