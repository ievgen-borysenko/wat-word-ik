import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { EXAM_SUBJECT_NAMES, OTHER_OPTION_NAMES, SCHOOL_LEVEL_NAMES } from '../data/secondary';
import { cellRuleOf, isExamSubject } from '../engine/exam';
import { admissionAt, fitOf, isHavoVwoProfile, isVmbo } from '../engine/route';
import { EXAM_SUBJECTS, HAVO_VWO_PROFILES, OTHER_OPTIONS, type HavoVwoProfile, type Lang, type Profession, type ProfileRule, type RathoSubject, type SchoolLevel } from '../engine/types';
import type { School, Way } from '../engine/way';
import { t, type MessageKey } from '../i18n';
import { floorAbout, floorLabel, whatTheyDo } from './format';
import { Announce, WayHead, steps } from './Parts';
import { LevelChoice, ProfileChoice, SubjectBoxes } from './SchoolChoices';
import { extras, level, profile, setExtra, setLevel, setProfile, showAll, showWay, ways, withSubjects } from './schoolStore';
import { andList, choicesText, groupsText, missing, profileList, profileName, profileShort, schoolName, schoolsText } from './schoolText';
import { lang } from './store';

/*
 * The way to one profession on a school page. Its stops are choices: the level, the profile
 * or direction, on the bovenbouw page the exam subjects; then the schools in between, where
 * the way is longer, and the study. A stop says above its buttons what the profession needs
 * and under them what the child's choice means, so no press moves the button under the
 * finger. The line at the top, always in view, has the steps left and the choices.
 */

// ── the rule of the study, by profile ──────────────────────────────────────

type Groups = readonly (readonly RathoSubject[])[];

interface RuleByProfile {
  readonly rule: ProfileRule;
  /** Profiles that lead there as they are. */
  readonly admits: readonly HavoVwoProfile[];
  /** Profiles that need subjects as well; those that need the same share one entry. */
  readonly needs: readonly { readonly profiles: readonly HavoVwoProfile[]; readonly groups: Groups }[];
  /** Profiles that do not lead there. */
  readonly other: readonly HavoVwoProfile[];
}

/**
 * The rule that holds at a level. The onderbouw page knows no subjects yet and reads a rule
 * by its profiles with at most one extra subject (`direct` and `bridge`), the bovenbouw page
 * by its cells in full: the same readings as the results of route.ts and exam.ts.
 */
function ruleAt(p: Profession, lv: SchoolLevel): RuleByProfile {
  const rule = admissionAt(p, lv);
  const read: ProfileRule = withSubjects.value ? rule : { direct: rule.direct, bridge: rule.bridge };
  const admits: HavoVwoProfile[] = [];
  const other: HavoVwoProfile[] = [];
  const needs = new Map<string, { profiles: HavoVwoProfile[]; groups: Groups }>();
  for (const pr of HAVO_VWO_PROFILES) {
    const cell = cellRuleOf(read, pr);
    if (cell.kind === 'admits') admits.push(pr);
    else if (cell.kind === 'noRight') other.push(pr);
    else {
      const key = JSON.stringify(cell.groups);
      const same = needs.get(key);
      if (same) same.profiles.push(pr);
      else needs.set(key, { profiles: [pr], groups: cell.groups });
    }
  }
  return { rule, admits, needs: [...needs.values()], other };
}

// ── the stops ──────────────────────────────────────────────────────────────

/** `todo`: a step still to take, `ok`: it fits, `plain`: neither. */
type StopState = 'todo' | 'ok' | 'plain';

interface StopProps {
  readonly id: string;
  readonly emoji: string;
  readonly title: string;
  readonly state: StopState;
  /** The words beside the title: how far this stop is. */
  readonly tag?: string;
  readonly children: ComponentChildren;
}

function Stop({ id, emoji, title, state, tag, here, children }: StopProps & { here: boolean }) {
  return (
    <li class={`stone ${state === 'ok' ? 'is-reached' : state === 'plain' ? 'is-plain' : ''} ${here ? 'is-here' : ''}`} data-stop={id}>
      <div class="stone-dot" aria-hidden="true">
        {emoji}
        {here && <span class="stone-me">🚶</span>}
      </div>
      <div class="stone-box">
        <div class="stone-head">
          <h3 id={`stop-${id}`}>{title}</h3>
          {tag && <p class="stone-left">{state === 'ok' ? `✓ ${tag}` : tag}</p>}
        </div>
        {children}
      </div>
    </li>
  );
}

/** What the child's choice means for this profession, under its buttons. */
const Result = ({ ok, roomy = false, children }: { ok: boolean; roomy?: boolean; children: ComponentChildren }) => (
  <p class={`stop-result ${ok ? 'is-ok' : ''} ${roomy ? 'is-roomy' : ''}`}>{children}</p>
);

const todo = (l: Lang, n: number) => t(l, 'path.todo', { steps: steps(l, n) });

function levelStop(p: Profession, way: Way, l: Lang, onPress: () => void): StopProps {
  const name = SCHOOL_LEVEL_NAMES[level.value][l];
  const ok = way.schools.length === 0;
  return {
    id: 'level',
    emoji: '🏫',
    title: t(l, 'school.level'),
    state: ok ? 'ok' : 'plain',
    tag: t(l, ok ? 'school.ok' : 'school.longer'),
    children: (
      <>
        <p class="stop-need">{p.level > 0 && t(l, `school.goes.${p.level as 1 | 2 | 3 | 4}`)}</p>
        <LevelChoice
          titled="stop-level"
          onChoose={(next) => {
            onPress();
            setLevel(next);
          }}
        />
        <Result ok={ok}>
          {ok ? t(l, 'school.level.fits', { level: name }) : t(l, 'school.level.longer', { level: name, schools: schoolsText(way.schools, l) })}
        </Result>
      </>
    ),
  };
}

/** What the profession needs of a profile, at havo and vwo. */
function profileNeed(p: Profession, l: Lang): string {
  if (p.level <= 2) return t(l, 'school.profile.any');
  const { admits, needs } = ruleAt(p, level.value);
  if (admits.length === HAVO_VWO_PROFILES.length) return t(l, 'school.profile.any');
  const lines: string[] = [];
  if (admits.length > 0) lines.push(t(l, 'school.profile.direct', { list: profileList(admits, l) }));
  const withMore = HAVO_VWO_PROFILES.filter((pr) => needs.some((n) => n.profiles.includes(pr)));
  if (withMore.length > 0) {
    const one = needs.every((n) => n.groups.length === 1);
    lines.push(t(l, one ? 'school.profile.subject' : 'school.profile.subjects', { list: profileList(withMore, l) }));
  }
  return lines.join(' ');
}

function profileResult({ profile: step, subjects }: Way, l: Lang): string {
  const chosen = profile.value;
  if (step.kind === 'choose' || step.kind === 'other') {
    const list = profileList(step.profiles, l);
    const text = step.kind === 'other' && chosen ? t(l, 'school.profile.other', { profile: profileName(chosen, l), list }) : t(l, 'school.profile.choose', { list });
    // The stop with the subjects says it itself; it is there until another profile must come first.
    return step.subject && !(withSubjects.value && step.kind === 'choose') ? `${text} ${t(l, 'school.profile.plus')}` : text;
  }
  if (!chosen) return t(l, 'school.profile.free');
  // On the bovenbouw page the subjects are a stop of their own.
  return subjects.length > 0 && !withSubjects.value
    ? t(l, 'school.profile.bridge', { profile: profileName(chosen, l), subjects: groupsText(subjects, l, false) })
    : t(l, 'school.profile.fits', { profile: profileName(chosen, l) });
}

function profileStop(p: Profession, way: Way, l: Lang, onPress: () => void): StopProps {
  const vmbo = isVmbo(level.value);
  const step = way.profile;
  const left = step.kind === 'choose' || step.kind === 'other' ? 1 + Number(step.subject) : withSubjects.value ? 0 : way.subjects.length;
  const chosen = profile.value;
  const best = fitOf(p, level.value, chosen);
  const need = !vmbo
    ? profileNeed(p, l)
    : best
      ? t(l, 'school.direction.best', { direction: profileName(best.direction, l) })
      : t(l, 'school.direction.any');
  const result = !vmbo
    ? profileResult(way, l)
    : chosen
      ? t(l, best?.yours ? 'school.direction.yours' : 'school.direction.other', { direction: profileName(chosen, l) })
      : t(l, 'school.direction.free');
  return {
    id: 'profile',
    emoji: '🧭',
    title: t(l, vmbo ? 'school.direction' : 'school.profile'),
    state: left === 0 ? 'ok' : 'todo',
    tag: left === 0 ? t(l, 'school.ok') : todo(l, left),
    children: (
      <>
        <p class="stop-need">{need}</p>
        <ProfileChoice
          titled="stop-profile"
          onChoose={(next) => {
            onPress();
            setProfile(next);
          }}
        />
        <Result ok={left === 0} roomy={withSubjects.value && !vmbo && !chosen}>
          {result}
        </Result>
      </>
    ),
  };
}

/** The extra subjects, on the bovenbouw page at havo and vwo; none when another profile comes first. */
function subjectsStop(p: Profession, way: Way, l: Lang, onPress: () => void): StopProps | null {
  if (!withSubjects.value || p.level <= 2 || isVmbo(level.value) || way.profile.kind === 'other') return null;
  const chosen = profile.value;
  const { admits, needs } = ruleAt(p, level.value);
  const base = { id: 'subjects', emoji: '📚', title: t(l, 'school.subjects') };
  const mine = isHavoVwoProfile(chosen) ? needs.filter((n) => n.profiles.includes(chosen)) : needs;
  if (mine.length === 0) {
    const text = chosen && admits.length < HAVO_VWO_PROFILES.length ? t(l, 'school.subjects.noneWith', { profile: profileName(chosen, l) }) : t(l, 'school.subjects.none');
    return { ...base, state: 'ok', tag: t(l, 'school.ok'), children: <Result ok>{text}</Result> };
  }
  const asked = new Set(mine.flatMap((n) => n.groups.flat()));
  const boxes = EXAM_SUBJECTS.filter((s) => asked.has(s));
  const have = boxes.filter((s) => extras.value.includes(s)).map((s) => groupsText([[s]], l, false));
  const left = way.subjects.length;
  return {
    ...base,
    state: !chosen ? 'plain' : left === 0 ? 'ok' : 'todo',
    ...(chosen ? { tag: left === 0 ? t(l, 'school.ok') : todo(l, left) } : {}),
    children: (
      <>
        <p class="stop-need">
          {mine.map((n) => t(l, 'school.subjects.need', { list: profileList(chosen ? n.profiles.filter((pr) => pr === chosen) : n.profiles, l), subjects: groupsText(n.groups, l, true) })).join(' ')}
        </p>
        <SubjectBoxes
          titled="stop-subjects"
          subjects={boxes}
          onToggle={(s, on) => {
            onPress();
            setExtra(s, on);
          }}
        />
        <Result ok={chosen !== null && left === 0}>
          {!chosen
            ? t(l, 'school.subjects.first')
            : left === 0
              ? t(l, 'school.subjects.met', { subjects: andList(have, l) })
              : t(l, 'school.subjects.missing', { subjects: groupsText(way.subjects, l, false) })}
        </Result>
      </>
    ),
  };
}

/** Which profile to choose at havo, for a way that goes there from vmbo. */
function havoProfile(p: Profession, l: Lang): string {
  const { direct, bridge } = admissionAt(p, 'havo');
  if (direct.length === HAVO_VWO_PROFILES.length) return t(l, 'school.after.havoAny');
  return direct.length > 0
    ? t(l, 'school.after.havo', { list: profileList(direct, l) })
    : t(l, 'school.after.havoSubject', { list: profileList(HAVO_VWO_PROFILES.filter((pr) => bridge[pr] !== undefined), l) });
}

/** A school between this one and the study: one step each. */
function schoolStop(p: Profession, schools: readonly School[], l: Lang): StopProps {
  const lines: Readonly<Record<School, string | null>> = {
    mbo2: t(l, 'school.after.mbo2'),
    mbo4: t(l, 'school.after.mbo4'),
    havo4: havoProfile(p, l),
    vwo5: t(l, 'school.after.vwo5'),
    // Always the alternative of vwo 5, whose line names both.
    propedeuse: null,
    hbo: t(l, 'school.after.hbo'),
  };
  return {
    id: schools.join('-'),
    emoji: '🎒',
    title: schoolName(schools, l),
    state: 'todo',
    tag: todo(l, 1),
    children: schools.map((s) => lines[s] && <p class="stop-need">{lines[s]}</p>),
  };
}

function studyStop(p: Profession, l: Lang): StopProps {
  const programme = p.admission && admissionAt(p, level.value).source?.programme;
  return {
    id: 'study',
    emoji: '🎓',
    title: floorLabel(p.level, l),
    state: 'plain',
    children: (
      <p class="stop-need">
        {floorAbout(p.level, l)}.{programme && <strong> {t(l, 'school.study', { programme })}</strong>}
      </p>
    ),
  };
}

// ── under the way: when to apply, and the rule in full ─────────────────────

/** When to apply, on the bovenbouw page: national dates only (docs/sources.md); nothing per programme. */
function Apply({ p }: { p: Profession }) {
  const l = lang.value;
  const keys: readonly MessageKey[] =
    p.level <= 2 ? ['apply.mbo', 'apply.mboCheck', 'apply.source'] : ['apply.bachelor', 'apply.fixus', 'apply.check', 'apply.source'];
  return (
    <section class="also apply" aria-labelledby="apply-title">
      <h3 id="apply-title">{t(l, 'apply.title')}</h3>
      <ul>
        {keys.map((key) => (
          <li key={key}>{t(l, key)}</li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The admission rule of the study for every profile, the subjects that have no box, a
 * footnote that lets a profile catch up in the first year, and the regulation row it was
 * checked against.
 */
function ruleLines(p: Profession, l: Lang): string[] {
  const lv = level.value;
  const { rule, admits, needs, other } = ruleAt(p, lv);
  const lines = [t(l, p.level === 4 || lv === 'vwo' ? 'rule.vwo' : 'rule.havo')];
  if (admits.length === HAVO_VWO_PROFILES.length) lines.push(t(l, 'rule.directAll'));
  else lines.push(admits.length > 0 ? t(l, 'rule.direct', { list: profileList(admits, l) }) : t(l, 'rule.directNone'));
  for (const n of needs) lines.push(t(l, 'rule.needs', { list: profileList(n.profiles, l), subjects: groupsText(n.groups, l, true) }));
  if (other.length > 0) lines.push(t(l, 'rule.other', { list: profileList(other, l) }));
  if (other.length > 0 && withSubjects.value) lines.push(t(l, 'rule.test'));
  const named = new Set(needs.flatMap((n) => n.groups.flat()).filter((s) => !isExamSubject(s)));
  const others = OTHER_OPTIONS.filter((o) => named.has(o)).map((o) => OTHER_OPTION_NAMES[o].name[l]);
  if (others.length > 0) lines.push(t(l, 'rule.others', { others: andList(others, l) }));
  const src = rule.source;
  if (src?.catchUp) {
    const subjects = andList(src.catchUp.subjects.map((s) => EXAM_SUBJECT_NAMES[s][l]), l);
    for (const pr of src.catchUp.profiles) lines.push(t(l, 'rule.catchUp', { profile: profileShort(pr, l), subjects }));
  }
  if (p.level === 3 && isVmbo(lv)) lines.push(t(l, 'rule.viaMbo'));
  lines.push(src?.verified ? t(l, src.cells === null ? 'rule.noRow' : 'rule.checked', { programme: src.programme }) : t(l, 'rule.unchecked'));
  return lines;
}

// ── the screen ─────────────────────────────────────────────────────────────

export function SchoolWay({ p }: { p: Profession }) {
  const l = lang.value;
  const [pressed, setPressed] = useState(false);
  const way = ways.value.get(p.id);
  if (!way) return null;
  const onPress = () => setPressed(true);
  const none = p.level === 0;
  const choices = none ? t(l, 'school.noDiploma') : choicesText(level.value, profile.value, withSubjects.value ? extras.value.length : 0, l);
  const status = way.fits ? t(l, 'school.fits') : t(l, 'path.left', { steps: steps(l, way.left) });
  const stops = none
    ? []
    : [
        levelStop(p, way, l, onPress),
        profileStop(p, way, l, onPress),
        subjectsStop(p, way, l, onPress),
        ...way.schools.map((s) => schoolStop(p, s, l)),
        studyStop(p, l),
      ].filter((s) => s !== null);
  const here = stops.find((s) => s.state === 'todo')?.id;
  return (
    <main class="path">
      <WayHead p={p} about={whatTheyDo(p, l)} onBack={() => showWay(null)} />
      <div class={`path-left ${way.fits ? 'is-done' : ''}`}>
        <p key={status} class="pop">
          {way.fits && <span aria-hidden="true">✓ </span>}
          {status}
        </p>
        <p class="path-choices">{choices}</p>
      </div>
      <Announce text={pressed ? [choices, status, ...missing(way, l)].join('. ') : ''} />
      {none ? (
        <p class="path-plain">
          {floorAbout(0, l)}. {t(l, 'card.noNeeds')}
        </p>
      ) : (
        <ol class="stones">
          {stops.map((s) => (
            <Stop key={s.id} {...s} here={s.id === here} />
          ))}
        </ol>
      )}
      {withSubjects.value && !none && <Apply p={p} />}
      {p.admission && (
        <details class="rule">
          <summary>{t(l, 'rule.title')}</summary>
          <ul>
            {ruleLines(p, l).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      )}
      <button type="button" class="all-link" onClick={() => showAll(true)}>
        {t(l, 'path.toAll')}
      </button>
    </main>
  );
}
