import { useRef } from 'preact/hooks';
import { PROFESSION_BY_ID } from '../data/professions';
import { SUBJECTS } from '../data/subjects';
import { GRADE_MAX, GRADE_MIN, type Subject } from '../engine/types';
import { t } from '../i18n';
import { shortName } from './format';
import {
  applyPreset,
  dismissFromLink,
  dragHint,
  dragHintSubject,
  fromLink,
  goal,
  lang,
  plusOneBySubject,
  setSlider,
  sliders,
  touchStartOf,
  undoTouch,
  type TouchStart,
} from './store';

const PRESETS = [
  { value: 3, key: 'presets.low' },
  { value: 6, key: 'presets.mid' },
  { value: 9, key: 'presets.high' },
] as const;

/** Position of grade `v` on the range track, as a CSS length (thumb width aware). */
function trackPos(v: number): string {
  const f = (v - GRADE_MIN) / (GRADE_MAX - GRADE_MIN);
  return `calc(var(--thumb) / 2 + (100% - var(--thumb)) * ${f})`;
}

function SliderRow({ subject }: { subject: Subject }) {
  const l = lang.value;
  const value = sliders.value[subject.id];
  const opens = plusOneBySubject.value[subject.id];
  const g = goal.value ? PROFESSION_BY_ID.get(goal.value) : undefined;
  const need = g?.needs.find((n) => n.subject === subject.id)?.min;
  const inputId = `slider-${subject.id}`;
  const touch = useRef<TouchStart | null>(null);
  const hintId = `hint-${subject.id}`;

  const shown = opens.slice(0, 2).map((p) => shortName(p, l));
  const more = opens.length - shown.length;
  const hint =
    opens.length > 0
      ? t(l, 'sliders.plusOne', { list: shown.join(', ') }) + (more > 0 ? ` ${t(l, 'sliders.more', { n: more })}` : '')
      : '';

  return (
    <div class="slider-row">
      {subject.id === dragHintSubject && dragHint.value && (
        // Decorative: the slider itself says what it is. Not focusable, not announced.
        <span class="drag-hint" aria-hidden="true">
          👇 {t(l, 'sliders.dragHint')}
        </span>
      )}
      <label class="slider-label" for={inputId}>
        <span class="slider-emoji" aria-hidden="true">
          {subject.emoji}
        </span>
        <span class="slider-name">{subject.name[l]}</span>
        {need !== undefined && (
          <span
            class={`goal-need ${value >= need ? 'is-met' : ''}`}
            title={t(l, 'sliders.goalMarker', { need })}
            aria-hidden="true"
          >
            ⚑{need}
          </span>
        )}
        <output class="slider-value" for={inputId}>
          {value}
        </output>
      </label>
      <div class="range-wrap" style={{ '--pct': trackPos(value) }}>
        {need !== undefined && (
          <span
            class={`goal-tick ${value >= need ? 'is-met' : ''}`}
            style={{ left: trackPos(need) }}
            aria-hidden="true"
          />
        )}
        <input
          id={inputId}
          type="range"
          min={GRADE_MIN}
          max={GRADE_MAX}
          step={1}
          value={value}
          aria-describedby={hint || need !== undefined ? hintId : undefined}
          onInput={(e) => setSlider(subject.id, Number((e.currentTarget as HTMLInputElement).value))}
          // A finger on the track sets the grade at once; if the touch then turns into a
          // scroll of the panel, the browser cancels it and the grade goes back.
          onPointerDown={(e) => {
            touch.current = e.pointerType === 'touch' ? touchStartOf(subject.id) : null;
          }}
          onPointerUp={() => {
            touch.current = null;
          }}
          onPointerCancel={() => {
            if (touch.current) undoTouch(subject.id, touch.current);
            touch.current = null;
          }}
        />
      </div>
      <p class="slider-hint" id={hintId} title={hint || undefined}>
        {hint}
        {need !== undefined && <span class="visually-hidden"> {t(l, 'sliders.goalMarker', { need })}</span>}
      </p>
    </div>
  );
}

/**
 * "These grades came from a link". Rendered twice: in the summary on wide screens (where it
 * takes the headline's line, so the slider column never scrolls) and in the slider panel on
 * narrow screens (where the summary has no room). CSS shows one of the two.
 */
export function FromLinkNotice({ place }: { place: 'summary' | 'panel' }) {
  if (!fromLink.value) return null;
  const l = lang.value;
  return (
    <div class={`from-link in-${place}`}>
      <p>{t(l, 'fromLink.text')}</p>
      <button
        type="button"
        class="from-link-close"
        aria-label={t(l, 'fromLink.dismiss')}
        onClick={() => {
          dismissFromLink();
          // The button disappears; keep focus in the panel, on what the notice points to.
          document.querySelector<HTMLElement>('.preset-btn')?.focus();
        }}
      >
        ×
      </button>
    </div>
  );
}

export function SlidersPanel() {
  const l = lang.value;
  return (
    <section class="sliders-panel" aria-labelledby="sliders-title">
      <div class="sliders-head">
        <h2 id="sliders-title">{t(l, 'sliders.title')}</h2>
        <p class="sliders-scale">{t(l, 'sliders.scale')}</p>
      </div>
      <FromLinkNotice place="panel" />
      <div class="presets" role="group" aria-label={t(l, 'presets.label')}>
        {PRESETS.map((p) => (
          <button key={p.value} type="button" class="preset-btn" onClick={() => applyPreset(p.value)}>
            {t(l, p.key)}
          </button>
        ))}
      </div>
      <div class="slider-list">
        {SUBJECTS.map((s) => (
          <SliderRow key={s.id} subject={s} />
        ))}
      </div>
    </section>
  );
}
