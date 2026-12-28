import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { DoorState } from '../engine/doors';
import type { Lang } from '../engine/types';
import { t } from '../i18n';
import { doorPieces } from './doorWords';
import { lang, reducedMotion } from './store';

/*
 * Parts that every page with doors shares (deuren.html, onderbouw.html, bovenbouw.html):
 * the small mark on a door, the legend of three small doors, and the short swing a door
 * makes when its state changes. A state is told by three cues at once, never by colour
 * alone: the leaf (shut, ajar, wide open), the mark (a lock, the step, a check) and the
 * colour (muted grey, the field's colour, warm light).
 */

const STATES: readonly DoorState[] = ['open', 'ajar', 'closed'];

/**
 * The mark on a door: a check when open, the step (`step`, "+1" by default) when almost
 * open, a small lock when not open yet, all drawn by doors.css (the step from
 * `data-step`). Decorative: the door's accessible name says the state and the step, so
 * the mark adds no text to the door's visible label either.
 */
export function DoorBadge({ state, step = '+1' }: { state: DoorState; step?: string }) {
  return <span class={`door-badge is-${state}`} data-step={state === 'ajar' ? step : undefined} aria-hidden="true" />;
}

/**
 * Three small doors with the page's word for each state, above the street. `step` is the
 * mark of the almost-open door, the same as on the page's own doors.
 */
export function DoorLegend({ words, step = '+1' }: { words: Readonly<Record<DoorState, string>>; step?: string }) {
  const l = lang.value;
  return (
    <ul class="door-legend" aria-label={t(l, 'doors.legendTitle')}>
      {STATES.map((s) => (
        <li key={s} class={`legend-door is-${s}`}>
          <span class="door-shape" aria-hidden="true">
            <span class="door-frame">
              <span class="door-leaf" />
            </span>
            <DoorBadge state={s} step={step} />
          </span>
          <span class="legend-word">{words[s]}</span>
        </li>
      ))}
    </ul>
  );
}

const RANK: Readonly<Record<DoorState, number>> = { closed: 0, ajar: 1, open: 2 };

/**
 * The class of a door whose state just changed: `is-opening` or `is-closing` for one
 * short CSS animation, then nothing again. The first render has no previous state, so a
 * page that opens, or loads grades from a link, shows its doors without motion. Under
 * reduced motion no class is set (and styles.css switches every animation off as well).
 */
export function useSwing(state: DoorState): { cls: string; onAnimationEnd: (ev: AnimationEvent) => void } {
  const prev = useRef(state);
  const [cls, setCls] = useState('');
  useEffect(() => {
    if (prev.current === state) return;
    const dir = RANK[state] > RANK[prev.current] ? 'is-opening' : 'is-closing';
    prev.current = state;
    if (reducedMotion()) return;
    // Remove the class for one frame, so the same animation can run again.
    setCls('');
    const frame = requestAnimationFrame(() => setCls(dir));
    return () => cancelAnimationFrame(frame);
  }, [state]);
  return {
    cls,
    onAnimationEnd: (ev) => {
      if (ev.animationName.startsWith('door-swing')) setCls('');
    },
  };
}

/**
 * A profession's name, under a door or on a card of the path page (`cls`). Long words may
 * break at their break points (doorWords.ts), with a hyphen drawn by CSS (.shy::before is
 * a soft hyphen), so the text itself has no soft hyphens: the accessible name, copy and
 * search see the plain words.
 */
export function DoorName({ name, lang, cls = 'door-name' }: { name: string; lang: Lang; cls?: string }) {
  const pieces = doorPieces(name, lang);
  return (
    <span class={cls}>
      {pieces.map((piece, i) => (
        <Fragment key={i}>
          {i > 0 && <span class="shy" />}
          {piece}
        </Fragment>
      ))}
    </span>
  );
}
