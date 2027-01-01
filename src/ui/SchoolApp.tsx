import { useState } from 'preact/hooks';
import { PROFESSION_BY_ID } from '../data/professions';
import { SCHOOL_LEVEL_NAMES } from '../data/secondary';
import { fitOf, isVmbo } from '../engine/route';
import { EXAM_SUBJECTS, type Field, type Lang, type Profession } from '../engine/types';
import { wayChange, type Way, type WayChange } from '../engine/way';
import { t, type MessageKey } from '../i18n';
import { AboutDialog } from './AboutDialog';
import { floorLabel } from './format';
import { Header } from './Header';
import { PageNav } from './PageNav';
import { Card, CardGroups, FieldFilter, PageFooter, Picker, Sheet, inOrder, namesText, steps, useScreenChange } from './Parts';
import { LevelChoice, ProfileChoice, SubjectBoxes } from './SchoolChoices';
import { all, extras, fitting, level, profile, schoolFragment, setExtra, setLevel, setProfile, showAll, showWay, ways, withSubjects, type SchoolPage } from './schoolStore';
import { choicesText, missing, profileName, subjectName } from './schoolText';
import { SchoolWay } from './SchoolWay';
import { goal, lang, linkFragment } from './store';

/*
 * The two school pages, for secondary school: onderbouw.html (klas 1-3) and
 * bovenbouw.html, which also asks for the exam subjects. Each has three screens over the
 * same choices: the cards to choose a profession, the way to it (SchoolWay.tsx), and all
 * professions with what is still missing for each.
 */

/** How many professions fit the choices, and the choices, as the way to all of them. */
function NowButton() {
  const l = lang.value;
  return (
    <button type="button" class="now-link" onClick={() => showAll(true)}>
      <span class="now-text">
        <strong>{t(l, 'school.count', { n: fitting.value })}</strong>{' '}
        <span class="now-choices">{choicesText(level.value, profile.value, withSubjects.value ? extras.value.length : 0, l)}</span>{' '}
        <span class="now-go">{t(l, 'path.toAll')}</span>
      </span>
      <span aria-hidden="true">›</span>
    </button>
  );
}

// ── all professions ────────────────────────────────────────────────────────

/** The last press: what was chosen, what it did, and the ways after it, so it is about these and no others. */
interface Last {
  readonly what: (l: Lang) => string;
  readonly change: WayChange;
  readonly after: ReadonlyMap<string, Way>;
}

/** What a press did, as labels and names: what fits now or no longer does, else what came nearer or moved away. */
function changeText({ gained, lost, nearer, further }: WayChange, l: Lang): { label: string; names: string }[] {
  const line = (key: MessageKey, list: readonly Profession[]) => (list.length > 0 ? [{ label: t(l, key), names: namesText(list, l, true) }] : []);
  const fits = [...line('cards.gained', gained), ...line('cards.lost', lost)];
  if (fits.length > 0) return fits;
  const moved = [...line('cards.nearer', nearer), ...line('cards.further', further)];
  return moved.length > 0 ? moved : [{ label: '', names: t(l, 'cards.same') }];
}

/** The level, the profile and the subjects, in the sheet. */
function MySchool({ last, act }: { last: Last | null; act: (what: Last['what'], set: () => void) => void }) {
  const l = lang.value;
  const count = t(l, 'school.count', { n: fitting.value });
  const did = last && changeText(last.change, l);
  const what = last?.what(l);
  const vmbo = isVmbo(level.value);
  return (
    <Sheet
      title={t(l, 'school.mine')}
      count={count}
      gain={last !== null && last.change.gained.length > 0}
      spoken={did ? `${what}. ${count}. ${did.map((d) => `${d.label} ${d.names}`.trim()).join('. ')}` : ''}
      change={
        did ? (
          <>
            <span class="grades-what">{what}</span>{' '}
            <span>
              {did.map((d) => (
                <span key={d.label} class="change-line">
                  {d.label && <strong>{d.label} </strong>}
                  {d.names}
                </span>
              ))}
            </span>
          </>
        ) : (
          t(l, 'school.hint')
        )
      }
    >
      <div class="school-choices">
        <div class={`school-fields ${withSubjects.value ? 'has-subjects' : ''}`}>
          <h4 id="level-title">{t(l, 'school.level')}</h4>
          <LevelChoice titled="level-title" onChoose={(next) => act((to) => SCHOOL_LEVEL_NAMES[next][to], () => setLevel(next))} />
          <h4 id="profile-title">{t(l, vmbo ? 'school.direction' : 'school.profile')}</h4>
          <ProfileChoice titled="profile-title" onChoose={(next) => act((to) => (next ? profileName(next, to) : t(to, 'school.none')), () => setProfile(next))} />
          {withSubjects.value && !vmbo && (
            <>
              <h4 id="subjects-title">{t(l, 'school.subjects')}</h4>
              <SubjectBoxes
                titled="subjects-title"
                subjects={EXAM_SUBJECTS}
                onToggle={(s, on) => act((to) => (on ? `+ ${subjectName(s, to)}` : t(to, 'school.without', { subject: subjectName(s, to) })), () => setExtra(s, on))}
              />
            </>
          )}
        </div>
      </div>
    </Sheet>
  );
}

/** What stands under the state on a card: where the way leads after school, or what is still missing. */
function cardLine(p: Profession, way: Way, l: Lang): string {
  if (!way.fits) return missing(way, l).join(', ');
  if (p.level === 0) return t(l, 'school.noDiploma');
  const line = t(l, 'school.after', { label: floorLabel(p.level, l) });
  const fit = fitOf(p, level.value, profile.value);
  if (!fit) return line;
  return `${line}, ${fit.yours ? t(l, 'school.fit.yours') : t(l, 'school.fit.best', { direction: profileName(fit.direction, l) })}`;
}

function All({ field, setField }: { field: Field | null; setField: (f: Field | null) => void }) {
  const l = lang.value;
  const [pressed, setPressed] = useState<Last | null>(null);
  // Choices from a link pasted into the address: the last press says nothing about them.
  const last = pressed && pressed.after === ways.value ? pressed : null;
  const act = (what: Last['what'], set: () => void) => {
    const before = ways.value;
    set();
    setPressed({ what, change: wayChange(inOrder(lang.value), before, ways.value), after: ways.value });
  };
  return (
    <main class="all">
      <div class="all-head">
        <h2 id="screen-title" tabIndex={-1}>
          {t(l, 'nav.all')}
        </h2>
        <p class="pick-sub">{t(l, 'path.pick.sub')}</p>
        <FieldFilter field={field} setField={setField} />
      </div>
      <MySchool last={last} act={act} />
      <CardGroups field={field} now="school.now" of={(p) => ({ left: ways.value.get(p.id)?.left ?? 0, fresh: last?.change.gained.includes(p) ?? false })}>
        {(c) => {
          const way = ways.value.get(c.p.id);
          return way ? (
            <Card
              key={c.p.id}
              card={c}
              state={c.left === 0 ? t(l, 'school.ok') : t(l, 'path.todo', { steps: steps(l, c.left) })}
              needs={cardLine(c.p, way, l)}
              to={() => showWay(c.p.id)}
            />
          ) : null;
        }}
      </CardGroups>
    </main>
  );
}

// ── the page ───────────────────────────────────────────────────────────────

const ABOUT: Readonly<Record<SchoolPage, readonly MessageKey[]>> = {
  onderbouw: ['school.about.onderbouw', 'school.about.steps', 'school.about.longer', 'school.about.all', 'school.about.profile', 'school.about.maths', 'school.about.vmbo', 'school.about.bbkb', 'school.about.rules'],
  bovenbouw: ['school.about.bovenbouw', 'school.about.steps', 'school.about.subjects', 'school.about.longer', 'school.about.all', 'school.about.profile', 'school.about.maths', 'school.about.vmbo', 'school.about.bbkb', 'school.about.rules'],
};
const ABOUT_BOTTOM: readonly MessageKey[] = ['school.about.demo', 'school.about.privacy'];

/** A school page (onderbouw.html or bovenbouw.html). */
export function SchoolApp({ page }: { page: SchoolPage }) {
  const p = goal.value ? PROFESSION_BY_ID.get(goal.value) : undefined;
  const [field, setField] = useState<Field | null>(null);
  const way = !all.value && p;
  useScreenChange(way ? p.id : null, all.value ? 'all' : 'pick');
  return (
    <div class={`path-app school-app ${all.value ? 'cards-app' : ''}`}>
      <Header />
      <PageNav page={page} grades={linkFragment.value} school={schoolFragment.value} all={{ on: all.value, show: showAll }} />
      {all.value ? (
        <All field={field} setField={setField} />
      ) : way ? (
        <SchoolWay key={p.id} p={p} />
      ) : (
        <Picker field={field} setField={setField} now={<NowButton />} onPick={showWay} />
      )}
      <PageFooter privacy="school.footer" />
      <AboutDialog top={ABOUT[page]} bottom={ABOUT_BOTTOM} levels />
    </div>
  );
}
