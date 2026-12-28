import { useState } from 'preact/hooks';
import { SUBJECTS } from '../data/subjects';
import { changeOf, type Change } from '../engine/change';
import { GRADE_MAX, type Field, type Lang, type Profession, type SubjectId } from '../engine/types';
import { t, type MessageKey } from '../i18n';
import { AboutDialog } from './AboutDialog';
import { subjectEmoji, subjectName } from './format';
import { Header } from './Header';
import { PageNav } from './PageNav';
import { Card, CardGroups, FieldFilter, LinkNotice, PageFooter, Pips, Sheet, Stepper, inOrder, namesText, steps } from './Parts';
import { evaluations, lang, linkFragment, otherViewHash, pathFragment, setSlider, sliders } from './store';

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

// ── "Mijn cijfers" ─────────────────────────────────────────────────────────

/** What a press did, as a label and names: all that became possible or went back on the way, else the nearest that moved. */
function changeText(c: Change, l: Lang): { label: string; names: string } {
  if (c.gained.length > 0) return { label: t(l, 'cards.gained'), names: namesText(c.gained, l, false) };
  if (c.lost.length > 0) return { label: t(l, 'cards.lost'), names: namesText(c.lost, l, false) };
  if (c.moved.length === 0) return { label: '', names: t(l, 'cards.same') };
  return { label: t(l, c.up ? 'cards.nearer' : 'cards.further'), names: namesText(c.moved, l, true) };
}

/** The ten grades, in the sheet. */
function Grades({ change, onStep }: { change: Change | null; onStep: (subject: SubjectId, by: 1 | -1) => void }) {
  const l = lang.value;
  const count = t(l, 'path.now', { n: [...evaluations.value.values()].filter((e) => e.open).length });
  const did = change && changeText(change, l);
  return (
    <Sheet
      title={t(l, 'cards.grades')}
      count={count}
      gain={change !== null && change.gained.length > 0}
      spoken={change && did ? `${subjectName(change.subject, l)}: ${change.grade}. ${count}. ${did.label && `${did.label} `}${did.names}` : ''}
      change={
        change && did ? (
          <span>
            <span class="grades-what">
              <span aria-hidden="true">{subjectEmoji(change.subject)}</span> {change.grade}
            </span>{' '}
            {did.label && <strong>{did.label} </strong>}
            {did.names}
          </span>
        ) : (
          t(l, 'cards.hint')
        )
      }
    >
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
    </Sheet>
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
      <Header />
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
        <CardGroups field={field} now="cards.now" of={(p) => ({ left: evaluations.value.get(p.id)?.stepsToOpen ?? 0, fresh: change?.gained.includes(p) ?? false })}>
          {(c) => (
            <Card
              key={c.p.id}
              card={c}
              // One pip is one step; from nine steps on the bar stays at its shortest.
              bar={<Pips have={Math.max(1, GRADE_MAX - c.left)} need={GRADE_MAX} flag={false} />}
              state={c.left === 0 ? t(l, 'cards.reached') : t(l, 'path.todo', { steps: steps(l, c.left) })}
              needs={needsText(c.p, l)}
              to={pathFragment(c.p.id)}
            />
          )}
        </CardGroups>
      </main>
      <PageFooter demo privacy="footer.privacy" />
      <AboutDialog top={ABOUT_TOP} bottom={ABOUT_BOTTOM} />
    </div>
  );
}
