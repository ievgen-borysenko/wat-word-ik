# How it works

> **Status: M0 demo, one exception.** Every number and rule on the pages
> (requirements, levels, pay, the vmbo directions) was made up for this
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
level and a profile (see "Third page: onderbouw" below). The fourth, for the
upper years after the profile choice, adds the exam subjects a pupil has on
top of the profile (see "Fourth page: bovenbouw" below). A switcher at the top
of every page leads to the others: by age, and for groep 6-8 between "Mijn
beroep" (`index.html`) and "Alle beroepen" (`deuren.html`). Each shows what is
**open**, never what you *will become*, and none shows probabilities.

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

## Third page: onderbouw

`onderbouw.html` is for klas 1-3 of secondary school (age 12-15), the years
before the profile choice. A child of that age has no use for ten
primary-school grades; what decides the route is the school level and the
profile. The input is two rows of buttons:

- **school level:** vmbo-bb/kb, vmbo-gl/tl, havo, vwo (default havo);
- **profile:** for havo and vwo the four profiles, Natuur & Techniek (N&T),
  Natuur & Gezondheid (N&G), Economie & Maatschappij (E&M) and Cultuur &
  Maatschappij (C&M); for vmbo four broad directions, Techniek, Zorg en
  welzijn, Economie and Groen. The real vmbo-bb/kb/gl has ten profiles; the
  page groups them into four for simplicity and says so in "How it works".
  Default: "not chosen yet".

The professions are the same 36 as on the first two pages, here as doors grouped by field,
each in one of three states (`src/engine/route.ts`):

- **open:** this level and profile lead there directly;
- **one step more** (detour): one extra step leads there, and the door names
  it. Its badge is an arrow (↪), not the "+1" of the grade pages: a step
  here is another route, not one more point on a slider;
- **not on this route** (closed for now): it needs another level or profile,
  and the door says which ("from havo up", "with N&G"). Nothing is shown as
  closed for good.

Under each door the page shows only its name and one short word for the
state; what "the door names" here and below (the step, what is needed) is on
its card and in its accessible name.

The profession's level stays the source of its diploma:

| Floor | From vmbo-bb/kb | From vmbo-gl/tl | From havo | From vwo |
|-------|-----------------|-----------------|-----------|----------|
| 0, 1 (no diploma, mbo 2-3) | open | open | open | open |
| 2 (mbo 4) | one step: mbo 2 first | open | open | open |
| 3 (hbo) | closed: from vmbo-gl/tl up | one step: via mbo 4 or havo 4 | by profile (havo rule) | by profile (vwo rule) |
| 4 (wo) | closed: from havo up | closed: from havo up | direct profile: one step via vwo 5 or an hbo first year (propedeuse); else closed | by profile |

A wo programme where no profile admits without an extra subject
(Geneeskunde, Diergeneeskunde) is closed from vmbo "from vwo up". From havo,
the profiles that admit with one extra subject (N&T, N&G) are two steps short,
and so is the level alone without a profile: the door says "from vwo up". A
profile that the regulation gives no right to admission (`#`: E&M and C&M
there) names the profiles that admit ("with N&T or N&G"), from havo as at vwo,
because vwo would not open the door for it; the card says the same ("another
profile is needed"). At vwo such a door names the profiles that admit with one
extra subject.

"By profile" uses the admission data of each hbo and wo profession: the
profiles that admit directly are **open**; a profile that one extra exam
subject brings up to the rule is **one step more**, and the door names the
subject; any other profile is **closed**, and the door names the direct
profiles. On the vmbo-gl/tl route via mbo 4 the profile rules do not apply;
at havo and vwo that route is not shown as a step (see the order of the
levels below). From havo to wo with a profile that would also need an extra
subject is two steps, so closed. The card's admission section follows the
profession and the level: "from havo" for hbo below vwo, "from vwo" for hbo
at vwo and for wo; at havo a wo card with a direct profile adds that vwo 5 or
an hbo first year comes first (with no direct profile the card leaves that
line out).

Two simplifications, both the stricter reading:

- vmbo-bb/kb is one button, and the page follows bb, the stricter half:
  with bb, mbo 4 comes after mbo 2 and hbo is two steps away. With kb, mbo 4
  is direct and hbo is one step via mbo 4; "How it works" says so.
- Where an admission row asks for more than one extra subject, the data
  holds the stricter reading: that profile is closed.

A vmbo direction never closes a door: a vmbo diploma of any direction admits
to mbo. For mbo professions the direction is only a **fit**: the door says
"fits your direction" or "fits best with Zorg en welzijn".

Without a profile, havo and vwo show what the level alone decides: open when
every profile opens it, else one step more "with N&T or N&G" (and the step,
if any). Each profile button counts how many doors that profile opens ("opens
28 of 36"); a vmbo direction counts the mbo jobs that fit it ("fits 4 of 15
mbo jobs"), because it opens and closes nothing.

Without a profile, and with a profile that admits to the programme (directly
or with one extra subject), a higher level never shows a door as less open.
A havo or vwo profile without admission is the one exception, on purpose: it
closes an hbo or wo door and names the profiles that do admit, while
vmbo-gl/tl shows the same hbo door one step away via mbo 4. From vmbo-gl/tl,
mbo 4 is the normal next school; for a havo or vwo pupil it is a route of
several years, not one extra step, and showing it would erase what the
profile choice changes. Every closed door names a level or profile that does
reach it; from havo, for Geneeskunde and Diergeneeskunde, the profiles named
reach it from vwo up. Unit tests check all of this for every profession.

An hbo programme has two rules, because the regulation has a table for
havo pupils and one for vwo pupils: at havo (and on the card at the vmbo
levels) the door follows the havo rule, at vwo the vwo rule. The card's
admission section says which ("from havo", "from vwo"). Where a wo row has a
footnote that lets a profile catch up subjects in the first year, the door
stays closed for that profile and the card adds a line about it.

The data per profession is in `src/data/professions.ts`. `vmbo` is
hand-written demo data like the rest of the file. `admission` follows the
Ratho row of one programme per profession, and `admission.source` names it;
[sources.md](sources.md) lists every row and how a cell becomes data. Which
programme stands for a profession (Built Environment for the construction
engineer, Technische Informatica for the software engineer, Natuurkunde for
the scientist) is our own editorial choice, not part of the regulation.

## Fourth page: bovenbouw

`bovenbouw.html` is for the upper years of secondary school, after the
profile choice and before the choice of a study. The onderbouw page judges a
profile before any subject is chosen; here the pupil knows which exam
subjects they take, and the page holds them against the full rule of each hbo
and wo programme. The input is the same two rows of buttons, plus, at havo
and vwo only, a box for each of five exam subjects the pupil may take on top
of the profile: wiskunde A, wiskunde B, natuurkunde, scheikunde and biologie.
No grades, no names; the profile may stay "not chosen yet".

**The rule of a cell.** Every Ratho cell of an hbo or wo programme is also
written by hand as a typed rule next to its text (`source.rules` in
`src/data/professions.ts`), never parsed from the text when the page runs:

- `*`: the profile admits;
- `#`: the profile gives no right to admission (an institution may still
  admit after an investigation of what the pupil knows);
- otherwise an AND of OR-groups: each group needs one of its subjects. The
  cell `(wisA of wisB) + (nat of nlt of o&o of PgP-T)` is two groups, `[wiskunde
  A, wiskunde B]` and `[natuurkunde, nlt, o&o, PgP-T]`.

A data test reads every cell's text with a small parser of its own and checks
that it says the same as the typed rule, that a typed cell is `*` exactly
where the profile is in `direct`, that a cell of one group holds the profile's
`bridge` subject and any other cell has none, and that every group holds at
least one exam subject, so the boxes can always meet it.

**Judging** (`src/engine/exam.ts`). A group is met when the pupil has one of
its exam subjects. Against the cell of the pupil's profile at the pupil's
level:

- every group met (or `*`, or a programme without a row): **open**;
- exactly one group missing: **one step more**, and the door names that
  group's exam subjects ("extra vak natuurkunde", or two subjects as
  alternatives);
- more groups missing: **not on this route** for now, and the door names what
  is missing ("nog nodig: (wiskunde A of wiskunde B) en natuurkunde");
- `#`: **not on this route** for now, and the door names the profiles that
  admit.

nlt, o&o and PgP-T are not boxes: they are not general exam subjects of every
school. A group is met only by its exam subjects, so a pupil who takes nlt
sees that group as missing; the card names these three in words where the
rule mentions them and says that they count where the rule names them.

hbo follows the havo rule at havo and the vwo rule (`admission.vwo`) at vwo,
as on the onderbouw page; wo follows the vwo rule. Below the programme's level
the page keeps the onderbouw routing, shared in one function
(`routeWith` in `src/engine/route.ts`): mbo 2 first from vmbo-bb/kb, via mbo
4 or havo 4 from vmbo-gl/tl. wo from havo is one step (vwo 5 or an hbo first
year) when the profile with the pupil's subjects meets the vwo rule.
Otherwise the door is closed and names what the vwo rule still misses: the
subjects, even a single one, since a subject and vwo 5 are two steps
(Natuurkunde with N&G: "nog nodig: natuurkunde en wiskunde B"; ticking both
makes it the one step), or for `#` the profiles that admit. Only without a
profile does a closed wo door at havo say "from vwo up". The vmbo levels have no boxes and show
the onderbouw doors; the subjects ticked at havo or vwo stay in memory, out of
the address, and come back when the level does.

Without a profile, havo and vwo show what the level alone decides, as on the
onderbouw page, now with the pupil's subjects: open when every profile opens
it, else one step more "with N&T or N&G". Each profile button counts the
doors it opens with the ticked subjects. Without any subject ticked every door
is in the same state as on the onderbouw page (from havo a closed wo door may
name subjects where the onderbouw page names a profile or the level); ticking
a subject never closes a door. Unit tests check both for every profession,
level and profile.

**The card** names the profession, the programme of the Ratho row, the
pupil's own line ("Met C&M en wiskunde A heb je nog nodig: natuurkunde"), the
rule for every profile in words, and the existing line on what it was checked
against. A card of an mbo, hbo or wo profession also says when to apply:

- a bachelor's programme (hbo or wo) that starts in September: through
  Studielink by 1 May;
- a programme with a limited number of places that selects (numerus fixus):
  by 15 January;
- mbo: by 1 April, at the mbo school itself.

These are national dates (see [sources.md](sources.md)). Which programmes
select differs per institution and per year, so the page names no programme
as selective; the card says to check the programme's own page.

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

The onderbouw page keeps its state the same way (`#n=havo&p=nt`): `n` is the
school level, `p` the profile, left out until one is chosen, and `l` the
language as above. Each page reads only its own keys and drops the others
from the address on its first write. The links between the two pages for
groep 6-8 and the two school pages carry only the chosen language (`#l=nl`),
never grades, a goal, a level or a profile. The links between the two school
pages carry the level, the profile and the chosen language.

The bovenbouw page adds one key (`#n=vwo&p=ng&x=wb.na&l=nl`): `x` holds the
ticked exam subjects as short codes joined by a dot (`wa` wiskunde A, `wb`
wiskunde B, `na` natuurkunde, `sk` scheikunde, `bi` biologie), always written
in that order, read in any order, and left out when no box is ticked or the
level is vmbo. Unknown codes are dropped. No link carries this key to another
page.

The hosting provider serves the files and sees an ordinary page request, like
for any web page, but never the grades, the goal, the level, the profile or the subjects: browsers do not send the
part after `#`. The address, with that part, stays in the browser history like
any other page.

When a fresh visit (not a reload or a back step) opens the page with grades
in the link, it says so in one line ("these grades came from a link"), until the
line is closed. Switching to the other page brings that line along until the
first change of a grade, or until it is closed; from then on the grades count as
the user's own, the switch carries the marker, and the other page does not show
the line.

On `index.html` choosing a profession adds a step to the browser history, so
Back returns to the cards with the grades as they are now. A link pasted into
the address of the open page, `index.html` or `deuren.html`, brings its own
grades, and Back brings back the grades and the language from before it. Forward
brings the link's grades again, with the line about them if it was still there.
To tell all this apart, each entry holds, next to its address, the word `path`,
a number that goes up with every such link, and its place in the history
(`path 2 3`); no grades and nothing about the user.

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
  languages; on the onderbouw page one of the four levels, one profile of
  that level and a language; on the bovenbouw page the same, plus any set of
  the five exam subjects. Anything else falls back to the defaults
  (`src/engine/hash.ts` and its tests). A link cannot put text or code on the
  page. A link that carries the view-switch marker by hand hides the "came
  from a link" line for that visit; it changes nothing else.

## Contributing

How to add a profession, a subject or a language, and how to run the checks:
[contributing.md](contributing.md).
