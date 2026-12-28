import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { PROFESSIONS, PROFESSION_BY_ID } from '../data/professions';
import { openSet, plusOne } from '../engine/scoring';
import type { Field, Need, Profession, SubjectId } from '../engine/types';
import { t, type MessageKey } from '../i18n';
import { AboutDialog } from './AboutDialog';
import { cardName, subjectEmoji, subjectName, whatTheyDo } from './format';
import { Header } from './Header';
import { PageLink, PageNav } from './PageNav';
import { Announce, FieldFilter, LinkNotice, Pips, PrimaryFooter, Stepper, inOrder, steps } from './PrimaryParts';
import { ProfessionName } from './ProfessionName';
import { evaluations, goal, lang, linkFragment, otherViewHash, setSlider, showGoal, sliders } from './store';

/*
 * The path page (index.html), for groep 6-8: first choose a profession, then see the way
 * to it. The way has one stop per school subject the profession needs, with the child's
 * grade, a flag at the grade it needs and the steps in between. The state is the same as
 * on the page with all professions (CardsApp.tsx): the grades and the profession (the
 * goal), in the URL hash.
 */

// ── screen 1: choose a profession ──────────────────────────────────────────

function Picker({ field, setField }: { field: Field | null; setField: (f: Field | null) => void }) {
  const l = lang.value;
  const shown = inOrder(l).filter((p) => field === null || p.field === field);
  return (
    <main class="pick">
      <h2 id="screen-title" tabIndex={-1}>
        {t(l, 'path.pick.title')}
      </h2>
      <p class="pick-sub">{t(l, 'path.pick.sub')}</p>
      {/* Before the cards: after 36 of them nobody would find it. */}
      <PageLink to="cards" fragment={otherViewHash.value.slice(1)} cls="now-link">
        <span class="now-text">
          <strong>{t(l, 'path.now', { n: openSet(PROFESSIONS, sliders.value).size })}</strong>{' '}
          <span class="now-go">{t(l, 'path.toAll')}</span>
        </span>
        <span aria-hidden="true">›</span>
      </PageLink>
      <FieldFilter field={field} setField={setField} />
      <ul class="jobs">
        {shown.map((p) => (
          <li key={p.id}>
            <button type="button" class="job" data-id={p.id} onClick={() => showGoal(p.id)}>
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

// ── screen 2: the path to the profession ───────────────────────────────────

/** One subject on the way. `here`: the first one that still has steps, where the child stands. */
function Stone({ need, here, onStep }: { need: Need; here: boolean; onStep: (subject: SubjectId, by: 1 | -1) => void }) {
  const l = lang.value;
  const { subject, min } = need;
  const have = sliders.value[subject];
  const text =
    have < min
      ? t(l, 'path.todo', { steps: steps(l, min - have) })
      : have === min
        ? `✓ ${t(l, 'path.reached')}`
        : `✓ ${t(l, 'path.over', { n: have - min })}`;
  return (
    <li class={`stone ${have < min ? '' : 'is-reached'} ${here ? 'is-here' : ''}`} data-subject={subject}>
      <div class="stone-dot" aria-hidden="true">
        {subjectEmoji(subject)}
        {here && <span class="stone-me">🚶</span>}
      </div>
      <div class="stone-box">
        <div class="stone-head">
          <h3>{subjectName(subject, l)}</h3>
          <p class="stone-left">{text}</p>
        </div>
        <Pips have={have} need={min} />
        <div class="stone-row">
          <Stepper subject={subject} value={have} onStep={(by) => onStep(subject, by)} />
          <p class="stone-info">
            {t(l, 'path.yourGrade')}
            <br />
            {t(l, 'path.needed', { n: min })}
          </p>
        </div>
      </div>
    </li>
  );
}

/** How many open professions show before "+ N more"; one more than this still shows whole. */
const FEW = 4;

/** What these grades already open besides this profession: what the last + opened first, then the same field. */
function AlsoOpen({ p, fresh }: { p: Profession; fresh: ReadonlySet<string> }) {
  const l = lang.value;
  const [all, setAll] = useState(false);
  const open = inOrder(l)
    .filter((q) => q.id !== p.id && evaluations.value.get(q.id)?.open)
    .sort((a, b) => Number(fresh.has(b.id)) - Number(fresh.has(a.id)) || Number(b.field === p.field) - Number(a.field === p.field));
  const shown = all || open.length <= FEW + 1 ? open : open.slice(0, FEW);
  return (
    <section class="also" aria-labelledby="also-title">
      <h3 id="also-title">{t(l, 'path.also')}</h3>
      <ul class="chips">
        {shown.map((q) => (
          <li key={q.id}>
            <button type="button" class={`chip ${fresh.has(q.id) ? 'is-fresh' : ''}`} data-id={q.id} onClick={() => showGoal(q.id)}>
              <span aria-hidden="true">{q.emoji}</span> {cardName(q, l)}
              {fresh.has(q.id) && <strong> {t(l, 'path.also.new')}</strong>}
            </button>
          </li>
        ))}
        {shown.length < open.length && (
          <li>
            <button type="button" class="chip is-more" onClick={() => setAll(true)}>
              {t(l, 'path.also.more', { n: open.length - shown.length })}
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}

function Path({ p }: { p: Profession }) {
  const l = lang.value;
  const left = evaluations.value.get(p.id)?.stepsToOpen ?? 0;
  const here = p.needs.find((n) => sliders.value[n.subject] < n.min)?.subject;
  const [pressed, setPressed] = useState<SubjectId | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());

  const step = (subject: SubjectId, by: 1 | -1) => {
    // From the state, not from what is on screen: two fast presses both count.
    const now = sliders.value;
    setFresh(new Set(by === 1 ? plusOne(PROFESSIONS, now, subject).map((q) => q.id) : []));
    setPressed(subject);
    setSlider(subject, now[subject] + by);
  };

  const status = left === 0 ? t(l, 'path.done') : t(l, 'path.left', { steps: steps(l, left) });
  const spoken = pressed === null ? '' : `${subjectName(pressed, l)}: ${sliders.value[pressed]}. ${status}`;

  return (
    <main class="path">
      <button type="button" class="back" onClick={() => showGoal(null)}>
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
          <p>{whatTheyDo(p, l)}</p>
        </div>
      </div>
      <p class={`path-left ${left === 0 ? 'is-done' : ''}`}>
        <span key={left} class="pop">
          {left === 0 && <span aria-hidden="true">🎉 </span>}
          {status}
        </span>
      </p>
      <Announce text={spoken} />
      {p.needs.length === 0 ? (
        <p class="path-plain">{t(l, 'card.noNeeds')}</p>
      ) : (
        <ol class="stones">
          {p.needs.map((n) => (
            <Stone key={n.subject} need={n} here={n.subject === here} onStep={step} />
          ))}
        </ol>
      )}
      <AlsoOpen p={p} fresh={fresh} />
      <PageLink to="cards" fragment={otherViewHash.value.slice(1)} cls="all-link">
        {t(l, 'path.toAll')}
      </PageLink>
    </main>
  );
}

// ── the page ───────────────────────────────────────────────────────────────

const ABOUT_TOP: readonly MessageKey[] = ['path.about.intro', 'path.about.steps', 'path.about.state'];
const ABOUT_BOTTOM: readonly MessageKey[] = ['about.demo', 'about.privacy'];

/**
 * When the screen changes: a new path starts at its top, and the picker comes back where
 * the child left it, with the focus on the card it came from. Nothing on the first render.
 */
function useScreenChange(id: string | null): void {
  const prev = useRef(id);
  const pickerTop = useRef(0);
  // The picker's position, kept while it is on screen.
  useEffect(() => {
    if (id !== null) return;
    const remember = () => {
      // Not the scroll to the top of a path that has just replaced the picker.
      if (prev.current === null) pickerTop.current = window.scrollY;
    };
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, [id]);
  useLayoutEffect(() => {
    if (prev.current === id) return;
    const from = prev.current;
    prev.current = id;
    window.scrollTo({ top: id === null ? pickerTop.current : 0, behavior: 'instant' });
    const card = id === null ? document.querySelector<HTMLElement>(`.job[data-id="${from}"]`) : null;
    (card ?? document.getElementById('screen-title'))?.focus({ preventScroll: true });
  }, [id]);
}

/** The path page (index.html). */
export function PathApp() {
  const l = lang.value;
  const id = goal.value;
  const p = id ? PROFESSION_BY_ID.get(id) : undefined;
  const [field, setField] = useState<Field | null>(null);
  useScreenChange(p ? p.id : null);
  return (
    <div class="path-app">
      <Header subtitle="path.subtitle" badge={false} />
      <PageNav page="index" grades={otherViewHash.value.slice(1)} school={linkFragment.value} />
      <LinkNotice />
      {p ? <Path key={p.id} p={p} /> : <Picker field={field} setField={setField} />}
      <PrimaryFooter />
      <AboutDialog top={ABOUT_TOP} bottom={ABOUT_BOTTOM} levels={false} />
    </div>
  );
}
