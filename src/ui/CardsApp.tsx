import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { SUBJECTS } from '../data/subjects';
import { changeOf, type Change } from '../engine/change';
import { GRADE_MAX, type Field, type Lang, type Profession, type SubjectId } from '../engine/types';
import { t, type MessageKey } from '../i18n';
import { AboutDialog } from './AboutDialog';
import { cardName, subjectEmoji, subjectName } from './format';
import { Header } from './Header';
import { PageLink, PageNav } from './PageNav';
import { Announce, FieldFilter, LinkNotice, Pips, PrimaryFooter, Stepper, inOrder, steps } from './PrimaryParts';
import { ProfessionName } from './ProfessionName';
import { evaluations, goal, lang, linkFragment, otherViewHash, pathFragment, setSlider, sliders } from './store';

/*
 * "Alle beroepen" (deuren.html), for groep 6-8: every profession as a card that says how
 * many steps the child's grades are from it, and "Mijn cijfers", the ten grades with a −
 * and a + button. What a press did is said inside "Mijn cijfers", next to the buttons, so
 * it is in view whatever the cards show. A card leads to the path of its profession
 * (PathApp.tsx). The state is the same as there, in the URL hash.
 */

// ── the cards ──────────────────────────────────────────────────────────────

/** "Technology +2, ✓ English": what each subject still asks; the ones reached have a check. */
function needsText(p: Profession, l: Lang): string {
  if (p.needs.length === 0) return t(l, 'cards.noNeeds');
  return p.needs
    .map(({ subject, min }) => {
      const name = subjectName(subject, l);
      const missing = min - sliders.value[subject];
      const text = missing > 0 ? t(l, 'cards.need', { subject: name, n: missing }) : `✓ ${name}`;
      // The number and the check stay on the line of their subject.
      return text.replaceAll(' ', '\u00A0');
    })
    .join(', ');
}

function Card({ p, left, fresh }: { p: Profession; left: number; fresh: boolean }) {
  const l = lang.value;
  return (
    <li data-id={p.id}>
      <PageLink to="index" fragment={pathFragment(p.id)} cls={`prof ${left === 0 ? 'is-now' : ''} ${fresh ? 'is-fresh' : ''}`}>
        <div class="prof-emoji" aria-hidden="true">
          {p.emoji}
        </div>
        <div class="prof-text">
          <div class="prof-head">
            <ProfessionName name={cardName(p, l)} lang={l} cls="prof-name" />
            {fresh && <strong class="prof-new">{t(l, 'path.also.new')}</strong>}
            {goal.value === p.id && <span class="prof-mine">{t(l, 'nav.mine')}</span>}
          </div>
          {/* One pip is one step; from nine steps on the bar stays at its shortest. */}
          <Pips have={Math.max(1, GRADE_MAX - left)} need={GRADE_MAX} flag={false} />
          <div class="prof-left">{left === 0 ? `✓ ${t(l, 'cards.reached')}` : t(l, 'path.todo', { steps: steps(l, left) })}</div>
          <div class="prof-needs">{needsText(p, l)}</div>
        </div>
      </PageLink>
    </li>
  );
}

/** Two groups: possible now (what the last + made possible first), then the rest, the shortest way first. */
function Cards({ field, fresh }: { field: Field | null; fresh: ReadonlySet<string> }) {
  const l = lang.value;
  const all = inOrder(l)
    .filter((p) => field === null || p.field === field)
    .map((p) => ({ p, left: evaluations.value.get(p.id)?.stepsToOpen ?? 0, fresh: fresh.has(p.id) }));
  const groups = [
    { key: 'now', title: 'cards.now', list: all.filter((c) => c.left === 0).sort((a, b) => Number(b.fresh) - Number(a.fresh)) },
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
              <ul class="profs">
                {list.map((c) => (
                  <Card key={c.p.id} {...c} />
                ))}
              </ul>
            </section>
          ),
      )}
    </div>
  );
}

// ── "Mijn cijfers" ─────────────────────────────────────────────────────────

/** How many professions a line names before "and N more"; one more than this still shows whole. */
const FEW = 2;

/** What a press did, as a label and names: all that became possible or went back on the way, else the nearest that moved. */
function changeText(c: Change, l: Lang): { label: string; names: string } {
  const names = (list: readonly Profession[]) => list.map((p) => cardName(p, l)).join(', ');
  if (c.gained.length > 0) return { label: t(l, 'cards.gained'), names: names(c.gained) };
  if (c.lost.length > 0) return { label: t(l, 'cards.lost'), names: names(c.lost) };
  if (c.moved.length === 0) return { label: '', names: t(l, 'cards.same') };
  return {
    label: t(l, c.up ? 'cards.nearer' : 'cards.further'),
    names: c.moved.length <= FEW + 1 ? names(c.moved) : t(l, 'cards.andMore', { list: names(c.moved.slice(0, FEW)), n: c.moved.length - FEW }),
  };
}

/**
 * The ten grades. On a phone a bar at the bottom of the screen that opens to a sheet, on
 * a wide screen a column beside the cards (cards.css). At its top, always in view: how
 * many professions are possible now, and under it what the last press did.
 */
function Grades({ change, onStep }: { change: Change | null; onStep: (subject: SubjectId, by: 1 | -1) => void }) {
  const l = lang.value;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  // The page keeps room for the sheet under its last card, and never scrolls the focus under it.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = new ResizeObserver(() => document.documentElement.style.setProperty('--sheet', `${el.offsetHeight}px`));
    measure.observe(el);
    return () => measure.disconnect();
  }, []);

  // The open sheet leaves the top of a phone free: the cards belong there, not the header.
  useLayoutEffect(() => {
    const cards = document.getElementById('cards');
    if (open && cards && cards.getBoundingClientRect().top > 0) cards.scrollIntoView({ behavior: 'instant' });
  }, [open]);

  const count = t(l, 'path.now', { n: [...evaluations.value.values()].filter((e) => e.open).length });
  const did = change && changeText(change, l);
  const what = change ? `${subjectName(change.subject, l)}: ${change.grade}.` : '';
  return (
    <section class="grades" aria-labelledby="grades-title" ref={ref}>
      <div class="grades-top">
        <p class="grades-count">{count}</p>
        <h3 id="grades-title">
          <span class="grades-word">{t(l, 'cards.grades')}</span>
          <button type="button" class="grades-toggle" aria-expanded={open} aria-controls="grades-body" onClick={() => setOpen(!open)}>
            {t(l, 'cards.grades')} <span aria-hidden="true">{open ? '▾' : '▴'}</span>
          </button>
        </h3>
      </div>
      <Announce text={did ? `${what} ${count}. ${did.label && `${did.label} `}${did.names}` : ''} />
      <div id="grades-body" class="grades-body" hidden={!open}>
        <p class={`grades-change ${change && change.gained.length > 0 ? 'is-gain' : ''}`}>
          {change && did ? (
            <>
              <span class="grades-what">
                <span aria-hidden="true">{subjectEmoji(change.subject)}</span> {change.grade}
              </span>{' '}
              <span>
                {did.label && <strong>{did.label} </strong>}
                {did.names}
              </span>
            </>
          ) : (
            t(l, 'cards.hint')
          )}
        </p>
        <ul class="grades-list">
          {SUBJECTS.map(({ id, emoji }) => (
            <li key={id} data-subject={id}>
              <span class="grades-subject">
                <span aria-hidden="true">{emoji}</span> {subjectName(id, l)}
              </span>
              <Stepper subject={id} value={sliders.value[id]} onStep={(by) => onStep(id, by)} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ── the page ───────────────────────────────────────────────────────────────

const ABOUT_TOP: readonly MessageKey[] = ['cards.about.cards', 'cards.about.grades', 'cards.about.order'];
const ABOUT_BOTTOM: readonly MessageKey[] = ['about.demo', 'about.privacy'];

/** All professions as cards (deuren.html). */
export function CardsApp() {
  const l = lang.value;
  const [field, setField] = useState<Field | null>(null);
  const [last, setLast] = useState<Change | null>(null);
  // Grades from a link pasted into the address: the last press says nothing about them.
  const change = last && last.after === sliders.value ? last : null;
  const step = (subject: SubjectId, by: 1 | -1) => {
    // From the state, not from what is on screen: two fast presses both count.
    const before = sliders.value;
    setSlider(subject, before[subject] + by);
    setLast(changeOf(inOrder(lang.value), before, sliders.value));
  };
  return (
    <div class="path-app cards-app">
      <Header subtitle="path.subtitle" badge={false} />
      <PageNav page="cards" grades={otherViewHash.value.slice(1)} school={linkFragment.value} />
      <LinkNotice />
      <main class="all">
        <div class="all-head">
          <h2 id="screen-title" tabIndex={-1}>
            {t(l, 'nav.all')}
          </h2>
          <p class="pick-sub">{t(l, 'path.pick.sub')}</p>
          <FieldFilter field={field} setField={setField} />
        </div>
        <Grades change={change} onStep={step} />
        <Cards field={field} fresh={new Set(change?.gained.map((p) => p.id))} />
      </main>
      <PrimaryFooter />
      <AboutDialog top={ABOUT_TOP} bottom={ABOUT_BOTTOM} levels={false} />
    </div>
  );
}
