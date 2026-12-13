import type { DoorState } from '../engine/doors';
import { t } from '../i18n';
import { lang } from './store';

/*
 * Parts that every page with doors shares (deuren.html, onderbouw.html, bovenbouw.html):
 * the small mark on a door and the legend of three small doors. A state is told by three cues at once, never by colour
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

/** Three small doors with the page's word for each state, above the street. */
export function DoorLegend({ words }: { words: Readonly<Record<DoorState, string>> }) {
  const l = lang.value;
  return (
    <ul class="door-legend" aria-label={t(l, 'doors.legendTitle')}>
      {STATES.map((s) => (
        <li key={s} class={`legend-door is-${s}`}>
          <span class="door-shape" aria-hidden="true">
            <span class="door-frame">
              <span class="door-leaf" />
            </span>
            <DoorBadge state={s} />
          </span>
          <span class="legend-word">{words[s]}</span>
        </li>
      ))}
    </ul>
  );
}
