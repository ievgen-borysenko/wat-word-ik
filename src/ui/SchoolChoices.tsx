import { useRef } from 'preact/hooks';
import { DIRECTION_NAMES, EXAM_SUBJECT_NAMES, PROFILE_NAMES, SCHOOL_LEVEL_NAMES } from '../data/secondary';
import { isHavoVwoProfile, profilesOf } from '../engine/route';
import { SCHOOL_LEVELS, type ExamSubject, type SchoolLevel, type SchoolProfile, type VmboDirection } from '../engine/types';
import { t } from '../i18n';
import { extras, level, profile } from './schoolStore';
import { lang } from './store';

/*
 * The child's choices on the two school pages: the level, the profile or the vmbo
 * direction, and on the bovenbouw page the exam subjects. The way to one profession and
 * the page with all of them show the same buttons.
 */

interface Choice {
  readonly key: string;
  readonly label: string;
  readonly note?: string;
}

/**
 * A group of buttons with radio-group semantics: one tab stop (the checked button), the
 * arrow keys, Home and End move the choice, and the choice follows focus. `titled` is the
 * id of the heading that names it.
 */
function RadioRow({ titled, choices, value, onChoose }: { titled: string; choices: readonly Choice[]; value: string; onChoose: (key: string) => void }) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (ev: KeyboardEvent, i: number) => {
    const n = choices.length;
    const next = { ArrowRight: (i + 1) % n, ArrowDown: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, ArrowUp: (i - 1 + n) % n, Home: 0, End: n - 1 }[ev.key];
    if (next === undefined) return;
    ev.preventDefault();
    const choice = choices[next];
    if (!choice) return;
    onChoose(choice.key);
    buttons.current[next]?.focus();
  };
  return (
    <div class="choice-row" role="radiogroup" aria-labelledby={titled}>
      {choices.map((c, i) => {
        const checked = c.key === value;
        return (
          <button
            key={c.key}
            ref={(el) => {
              buttons.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            class={`choice-btn ${c.key === NONE ? 'is-none' : ''}`}
            data-key={c.key}
            onClick={() => {
              if (!checked) onChoose(c.key);
            }}
            onKeyDown={(ev) => onKeyDown(ev, i)}
          >
            <span class="choice-label">{c.label}</span> {c.note && <span class="choice-note">{c.note}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function LevelChoice({ titled, onChoose }: { titled: string; onChoose: (level: SchoolLevel) => void }) {
  const l = lang.value;
  return (
    <RadioRow
      titled={titled}
      choices={SCHOOL_LEVELS.map((s) => ({ key: s, label: SCHOOL_LEVEL_NAMES[s][l] }))}
      value={level.value}
      onChoose={(key) => onChoose(key as SchoolLevel)}
    />
  );
}

/** The key of "not chosen yet" in the profile row. */
const NONE = 'none';

/** The four profiles, or at vmbo the four directions, and "not chosen yet". */
export function ProfileChoice({ titled, onChoose }: { titled: string; onChoose: (profile: SchoolProfile | null) => void }) {
  const l = lang.value;
  return (
    <RadioRow
      titled={titled}
      choices={[
        ...profilesOf(level.value).map((p) =>
          isHavoVwoProfile(p) ? { key: p, label: PROFILE_NAMES[p].short[l], note: PROFILE_NAMES[p].name[l] } : { key: p, label: DIRECTION_NAMES[p as VmboDirection][l] },
        ),
        { key: NONE, label: t(l, 'school.none') },
      ]}
      value={profile.value ?? NONE}
      onChoose={(key) => onChoose(key === NONE ? null : (key as SchoolProfile))}
    />
  );
}

/** A box for each of these exam subjects: native checkboxes, one tab stop each, Space toggles. */
export function SubjectBoxes({ titled, subjects, onToggle }: { titled: string; subjects: readonly ExamSubject[]; onToggle: (subject: ExamSubject, on: boolean) => void }) {
  const l = lang.value;
  return (
    <div class="choice-row" role="group" aria-labelledby={titled}>
      {subjects.map((s) => (
        <label key={s} class={`extra-btn ${extras.value.includes(s) ? 'is-checked' : ''}`}>
          <input type="checkbox" class="extra-box" data-key={s} checked={extras.value.includes(s)} onChange={(ev) => onToggle(s, ev.currentTarget.checked)} />
          <span class="extra-mark" aria-hidden="true" />
          <span class="choice-label">{EXAM_SUBJECT_NAMES[s][l]}</span>
        </label>
      ))}
    </div>
  );
}
