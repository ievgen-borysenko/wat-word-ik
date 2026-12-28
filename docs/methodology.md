# How it works

> **Status: M0 demo, one exception.** Every number and rule on the pages
> (requirements, levels, the vmbo directions) was made up for this
> prototype to make the picture readable. It is approximate demo data, not
> real admission rules and not career advice. The exception is the admission
> to hbo and wo, by school profile on the onderbouw page and by profile and
> exam subject on the bovenbouw page: it was checked against the Dutch
> admission regulation (Ratho) of 1 September 2026. The national dates to
> apply on the bovenbouw page were checked on rijksoverheid.nl and in the
> Ratho; see [sources.md](sources.md).

## What the pages show

The site has four pages. The first two, for groep 6-8 of primary school,
answer one question from two sides: *what do I need for this profession?*
(`index.html`) and *with grades like these, which professions are open to me?*
(`deuren.html`). The third, for klas 1-3 of secondary school, asks the same of a school
level and a profile. The fourth, for the upper years after the profile choice, adds
the exam subjects a pupil has on top of the profile (see "The two school pages"
below). A switcher at the top
of every page leads to the others: by age, and between "Mijn beroep" and "Alle
beroepen". For groep 6-8 these are two pages (`index.html` and `deuren.html`); a
school page shows both itself. Each shows what is **possible**, never what you
*will become*, and none shows probabilities. The demo pay in the data is on no
page.

## Inputs

Ten school subjects, each with a grade from 1 to 10 (the Dutch grade scale):
maths, physics, chemistry, biology, Dutch, English, history and society,
geography, technology, art and design. Default: 6 everywhere. `index.html`
shows the subjects of the chosen profession, each with a − and a + button;
`deuren.html` shows all ten under "Mijn cijfers", with the same buttons.

## Professions

36 professions on five levels of education: no diploma needed (0), mbo 2-3 (1),
mbo 4 (2), hbo (3) and wo (4). Each profession above level 0 lists 2 to 4
subjects with a minimum grade (4 to 9); those of level 0 list none.

**What the minimums are.** They are illustrative demo numbers, set by hand. They
are chosen so that a higher level of education asks for more. From a 6 in every
subject:

| Level | Steps left |
|-------|------------|
| no diploma, mbo 2-3 | 0 |
| mbo 4 | 1 |
| hbo | 2 or 3 |
| wo | 4 to 7 |

A unit test pins this table. With other grades the levels can overlap: a child who
is strong in the right subjects can be nearer to a wo profession than to an mbo
one.

**What they are not.** They are not admission rules and come from no source. Real
mbo admission is by diploma, not by a grade of 7: the 7 that every mbo 4
profession asks for in one subject only stands for "one strong subject". Admission
to hbo and wo is by diploma, school profile and exam subjects. So the steps say
how many points are left to the flags on the page, not how likely a profession
is. Real data is a later milestone (see [sources.md](sources.md)).

## When a profession is open

For a profession and the current grades:

- **deficits**: every listed subject whose grade is below the minimum, as
  *have* and *need*;
- **steps**: the sum of *need - have* over the deficits, that is, the smallest
  number of +1 steps on a grade that opens the profession;
- **open**: no deficits, so no steps left.

Nothing else counts: not the other subjects, and no average.

**Monotonic:** raising a grade can only shrink the deficits, so it never closes
a profession. A property test checks this over 500 seeded random sets of grades.

## First page: the path

`index.html` first shows the 36 professions as cards, alphabetically, with a
filter by field of work. Above the cards stands how many professions are open with
the current grades, with a link to all of them. A tap on a card shows the way to
that profession: a stop per subject, with the grade, ten pips, a flag 🏁 at the minimum and the steps left on that
stop. The line above the stops says the steps left on the whole way. It stays in
view, and every press below a flag changes it; a press past a flag changes the
text of that stop ("2 extra"). At zero steps it says that the child
is there. Below the stops are the other professions that the same grades open;
one that the last + opened comes first. Low grades read as "so many steps to go":
the page has no locks, no closed state and no verdict. Level and pay are not on
this page.

## Ladders

Some professions form a ladder in one line of work, for example
electrical installer → electrical technician → electrical engineer (hbo) →
electrical engineer (wo). Each rung asks a bit more. The ladders are in the data
and its tests; no page shows them.

## Second page: all professions

`deuren.html` shows all professions at once, over the same grades, data and
engine, as cards. Each card says:

- **the steps left**: "nog 5 stappen", the steps of the profession as above, or
  "kan nu al" at zero steps;
- **a bar** of ten pips, in which one pip still to do is one step. From nine
  steps on the bar stays at its shortest; the text keeps counting;
- **every subject it needs**: with the points still missing ("Techniek +2") or a
  check when its minimum is reached.

The cards stand in two groups: first the professions that are possible now,
alphabetically, then the others, the fewest steps first and alphabetically at the
same number. They are never ordered by level or pay, and neither is on this page.
The filter by field of work is the one of the first page. A tap on a card opens
the path to that profession, with the same grades.

"Mijn cijfers" holds the ten grades, each with a − and a + button: on phones a bar
at the bottom of the screen that opens to a sheet, on wide screens a column beside
the cards. At its top stands how many professions are possible now, and under that
what the last press did, in the first of these forms that applies:

- "Nu erbij": every profession that became possible, by name. Their cards come
  first in their group, marked as new;
- "Weer onderweg": every profession that is some steps away again;
- "Dichterbij" or "Iets verder": the professions whose steps changed, the
  nearest first: up to three by name, or two and how many more;
- a sentence that all professions stay the same.

So every press changes a text next to the buttons, also one that opens nothing.
Like the first page, this one has no locks, no closed state and no verdict. The
two pages for groep 6-8 link to each other with the same address after `#`.

## The two school pages

`onderbouw.html` is for klas 1-3 of secondary school (age 12-15), the years before
the profile choice. A child of that age has no use for ten primary-school grades;
what decides the route is the school level and the profile. `bovenbouw.html` is for
the upper years, after the profile choice and before the choice of a study, and
adds the exam subjects. Both have the same three screens:

- **the cards** to choose a profession, with the filter by field of work, as on the
  first page. Above them stands how many professions fit the choices now;
- **the way** to the chosen profession;
- **all professions** as cards, as on the second page.

The choices, the same on the way and with all professions:

- **school level:** vmbo-bb/kb, vmbo-gl/tl, havo, vwo (default havo);
- **profile:** for havo and vwo the four profiles, Natuur & Techniek (N&T),
  Natuur & Gezondheid (N&G), Economie & Maatschappij (E&M) and Cultuur &
  Maatschappij (C&M); for vmbo four broad directions, Techniek, Zorg en
  welzijn, Economie and Groen. The real vmbo-bb/kb/gl has ten profiles; the
  page groups them into four for simplicity and says so in "How it works".
  Default: "not chosen yet";
- **exam subjects**, on the bovenbouw page at havo and vwo only: a box for
  wiskunde A, wiskunde B, natuurkunde, scheikunde and biologie, for a subject the
  pupil takes on top of the profile.

### The way

Each stop says above its buttons what the profession needs and under them what the
choice means for it. The line at the top, always in view, has the steps left and
the choices, so every press changes a text on the screen, and no press moves the
buttons. The stops:

- **level**: where the profession goes on to study, and whether the level leads
  there directly or by a longer way;
- **profile** or **direction**: the profiles that fit, with or without extra
  subjects. On the onderbouw page a chosen profile that needs extra subjects fits
  if the child also chooses those later, and the line names the profiles that need
  none, if there are any. Another profile is asked for only where the rule gives
  the chosen one no right to admission (`#`). A vmbo direction never adds a step: a
  vmbo diploma of any direction admits to mbo. For mbo professions the page says
  which direction fits best;
- **extra subjects** (bovenbouw page, hbo and wo at havo and vwo): the boxes for
  the subjects that the rule of the study names for the profile. When another
  profile has to come first, this stop waits for it;
- **each school in between**, one step each (see the table below). From
  vmbo-gl/tl the stop with havo 4 says that this takes a vmbo exam in one extra
  subject, and names the profiles that fit, with or without extra subjects;
- **the study**, with the programme whose rule the page uses.

A profession without a diploma has no stops: it fits at once.

**The steps left** are the schools in between, plus one for a profile that has
to be chosen or changed, plus one for each group of subjects that is missing. They
count the way with the profile the child has chosen, also when another profile
would be shorter: N&G with physics and maths B to add is two steps, on both pages,
and on the onderbouw page the line adds that N&T needs nothing extra. At zero
steps the page says that it fits. That is exactly when the engine judges the
profession open for these choices; a test compares the two for every profession,
level, profile and set of subjects (`src/engine/way.test.ts`).

The schools in between come from the level alone:

| The study | From vmbo-bb/kb | From vmbo-gl/tl | From havo | From vwo |
|-----------|-----------------|-----------------|-----------|----------|
| none, mbo 2-3 | - | - | - | - |
| mbo 4 | mbo 2 | - | - | - |
| hbo | mbo 2, mbo 4 | mbo 4 or havo 4 | - | - |
| wo | mbo 2, mbo 4, hbo | havo 4, then vwo 5 or the first year of hbo | vwo 5 or the first year of hbo | - |

vmbo-bb/kb is one button, and the page follows bb, the stricter half: with kb, mbo
4 is direct. The stop "mbo 2" and "How it works" say so.

Under the stops, folded in, stands the exact rule of an hbo or wo study, in full
and the same on both pages: what each profile needs, the subjects that are not
exam subjects of every school, a footnote that lets a profile catch up subjects in
the first year, that the profile rules do not apply via mbo 4, and the regulation
row it was checked against.

### All professions

The cards stand in two groups: what fits now, alphabetically, then the others, the
fewest steps first. A card of the first group says what comes after school, and at
vmbo which direction fits; a card of the second says how many steps are left and
what is missing, in words ("ander profiel nodig: N&T of N&G", "vak erbij:
natuurkunde", "eerst mbo 4 of havo 4"). On the onderbouw page it also names the
profiles that need no extra subject: "vakken erbij: natuurkunde en wiskunde B (met
N&T niet nodig)". A tap opens the way.

"Mijn school" holds the choices as "Mijn cijfers" holds the grades. After a press
it says which professions fit now ("Nu erbij") and which are on the way again
("Weer onderweg"); a press can do both. When neither changes it says which came
nearer or moved away, or that all stay the same. Up to three are named, else two
and how many more.

## Admission by profile and subject

The admission engine (`src/engine/route.ts`, `src/engine/exam.ts`) judges a
profession for a level, a profile and, on the bovenbouw page, the exam subjects. It
knows three results: **open**, **one step more** and **closed**. They are names in
the code: the pages show an open result as "fits", and for the other two the way
with its steps, so nothing on them is closed.

For the onderbouw page the engine judges a profile before any subject is chosen, by
the admission data of each hbo and wo profession: a profile admits directly (open),
or with one extra exam subject (one step more), or the result is closed. Where an
admission row asks for more than one extra subject, the result is closed too. The
page does not show that as another profile being needed: its way reads the full
rule (`src/engine/way.ts`) and names the subjects to add, one step each. So the
result decides only whether the profession fits now, and there the two agree.

The bovenbouw page holds the pupil's subjects against the full rule.

**The rule of a cell.** Every Ratho cell of an hbo or wo programme is also
written by hand as a typed rule next to its text (`source.rules` in
`src/data/professions.ts`), never parsed from the text when the page runs:

- `*`: the profile admits;
- `#`: the profile gives no right to admission (an institution may still
  admit after an investigation of what the pupil knows; the exact rule on the page
  says so);
- otherwise an AND of OR-groups: each group needs one of its subjects. The
  cell `(wisA of wisB) + (nat of nlt of o&o of PgP-T)` is two groups, `[wiskunde
  A, wiskunde B]` and `[natuurkunde, nlt, o&o, PgP-T]`.

A data test reads every cell's text with a small parser of its own and checks
that it says the same as the typed rule, that a typed cell is `*` exactly
where the profile is in `direct`, that a cell of one group holds the profile's
`bridge` subject and any other cell has none, and that every group holds at
least one exam subject, so the boxes can always meet it.

A group is met when the pupil has one of its exam subjects. nlt, o&o and PgP-T are
not boxes: they are not general exam subjects of every school. So a pupil who
takes nlt sees that group as missing; the page names these three in words where
the rule mentions them and says that they count there.

An hbo programme has two rules, because the regulation has a table for havo
pupils and one for vwo pupils: at vwo the vwo rule holds, at every other level the
havo rule. wo follows the vwo rule at every level. Where a wo row has a footnote
that lets a profile catch up subjects in the first year, that profile still counts
as one that needs them; the exact rule adds a line about it.

The boxes ticked at havo or vwo stay in memory when the level changes to vmbo, out
of the address, and come back when the level does. Without a profile a profession
fits only when every profile fits. Ticking a subject never takes a profession
away. Unit tests check both, for every profession, level and profile.

The data per profession is in `src/data/professions.ts`. `vmbo` is
hand-written demo data like the rest of the file. `admission` follows the
Ratho row of one programme per profession, and `admission.source` names it;
[sources.md](sources.md) lists every row and how a cell becomes data. Which
programme stands for a profession (Built Environment for the construction
engineer, Technische Informatica for the software engineer, Natuurkunde for
the scientist) is our own editorial choice, not part of the regulation.

**When to apply** stands under the way on the bovenbouw page, for every profession
with a study:

- a bachelor's programme (hbo or wo) that starts in September: through
  Studielink by 1 May;
- a programme with a limited number of places that selects (numerus fixus):
  by 15 January;
- mbo: by 1 April, at the mbo school itself.

These are national dates (see [sources.md](sources.md)). Which programmes
select differs per institution and per year, so the page names no programme
as selective; it says to check the programme's own page.

## Privacy

Each page itself stores nothing and sends nothing: no accounts, no cookies, no
local storage, no analytics, no network requests. Everything runs in the
browser.

The state lives only in the part of the address after `#`
(`#s=6666666666&g=arts`), so a link can be shared. The language is added
(`&l=en`) only when it came with the link or was picked on the page;
otherwise each visitor gets their own browser language. The link between the
two pages for groep 6-8 adds `&v=1`, the view-switch marker, when the grades are the user's own;
it carries no data, and the page it opens drops it from the address.

The school pages keep their state the same way
(`#n=vwo&p=ng&x=wb.na&g=arts&a=1&l=nl`): `n` is the school level, `p` the profile,
left out until one is chosen, `g` the chosen profession and `l` the language as
above, and `a=1` says that all professions show. `x`, on the bovenbouw page only,
holds the ticked exam subjects as short codes joined by a dot (`wa` wiskunde A,
`wb` wiskunde B, `na` natuurkunde, `sk` scheikunde, `bi` biologie), always written
in that order, read in any order, and left out when no box is ticked or the level
is vmbo. Unknown codes are dropped.

Each page reads only its own keys and drops the others from the address on its
first write. The links between the two pages for groep 6-8 and the two school
pages carry the chosen profession and the chosen language (`#g=arts&l=nl`), never
grades, a level or a profile. The links between the two school pages carry
everything but the exam subjects.

The hosting provider serves the files and sees an ordinary page request, like
for any web page, but never the grades, the profession, the level, the profile or
the subjects: browsers do not send the part after `#`. The address, with that part, stays in the browser history like
any other page.

When a fresh visit (not a reload or a back step) opens the page with grades
in the link, it says so in one line ("these grades came from a link"), until the
line is closed. Switching to the other page brings that line along until the
first change of a grade, or until it is closed; from then on the grades count as
the user's own, the switch carries the marker, and the other page does not show
the line.

On `index.html` choosing a profession adds a step to the browser history, so
Back returns to the cards with the grades as they are now. The school pages do
the same for a profession and for the screen with all of them, with the level,
the profile and the subjects in place of the grades. A link pasted into the
address of any open page brings its own grades or choices, and Back brings back
the grades and the language from before it. Forward brings the link's grades
again, with the line about them if it was still there. Back from the path page
to `deuren.html`, another document, shows the grades that page had when it was
left; Forward and the switcher carry the newer ones. The same holds for the
choices between the two school pages. To tell all this apart, each entry holds,
next to its address, the word `path`, a number that goes up with every such
link, and its place in the history (`path 2 3`); no grades, no choices and
nothing about the user.

After a reload the page knows only the addresses: the line about the link does
not come back, and the grades are read from the address of the entry. An entry
that was not on screen since the last press still has the grades from before it.
So a jump back over several entries at once, after a reload, can show older
grades. Forward from there finds the newer ones. But they are lost when the page
is reloaded once more on that older entry, or a grade is changed there: then the
older grades count as the newest, and Forward writes them over the newer ones.

## Limits

- **Framing.** The site is plain static files without response headers. A
  page like this cannot forbid another site from showing it inside a frame:
  that needs a header (`Content-Security-Policy: frame-ancestors` or
  `X-Frame-Options`), and `frame-ancestors` has no effect in a `<meta>` tag.
  That is acceptable here: there are no accounts, no actions that change
  anything outside the page and no data to take, so a framing site can only
  show the page as it is.
- **Crafted links.** A link can only choose among known values: ten grades
  from 1 to 10, one goal from the list of professions and one of the three
  languages; on the school pages one of the four levels, one profile of that
  level, a goal, one of the screens and a language, and on the bovenbouw page any
  set of the five exam subjects. Anything else falls back to the defaults
  (`src/engine/hash.ts` and its tests). A link cannot put text or code on the
  page. A link that carries the view-switch marker by hand hides the "came
  from a link" line for that visit; it changes nothing else.

## Contributing

How to add a profession, a subject or a language, and how to run the checks:
[contributing.md](contributing.md).
