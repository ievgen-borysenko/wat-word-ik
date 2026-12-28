# Wat word ik?

A small website of four pages for children from about age 10 (groep 7/8 and
up) that shows **why** to study and **what** to study. On the first page, choose
one of 36 professions and see the way to it: one stop for each school subject
it needs, with your own grade (1-10, the Dutch grade scale), a flag at the grade
it asks for, and how many steps are left. Below the flag every press on + or −
changes that number.

![A short tour of the site, recorded before the four pages were rebuilt: it opens on the earlier first page, a building of professions, and then shows the earlier second page, a street of doors, and the earlier onderbouw and bovenbouw pages, with doors too.](docs/demo.gif)

*The animation was recorded before the four pages were rebuilt: it still shows
the earlier ones.*

Try it: <https://ievgen-borysenko.github.io/wat-word-ik/>

The second page, `deuren.html`, shows all professions as cards for the same
grades: which are possible now, and how many steps the others are away. Under
"Mijn cijfers" all ten grades have a + and a − button, and each press says there
which professions it added.

A third page, `onderbouw.html`, is for the next age: klas 1-3 of secondary
school (about 12 to 15), before the profile choice. It starts the same way, with
a profession, but the stops on the way are choices instead of grades: the school
level (vmbo-bb/kb, vmbo-gl/tl, havo, vwo) and the profile or vmbo direction. Each
stop says what the profession needs, what you have chosen and whether it fits. A
level that does not lead there directly gives a longer way, with the schools in
between as stops of their own (for example mbo 4, then hbo).

A fourth page, `bovenbouw.html`, is for the upper years of havo and vwo, after
the profile choice and before the choice of a study. It adds a stop with the exam
subjects a pupil has besides the profile (maths A or B, physics, chemistry,
biology), held against the admission rule of the hbo or wo programme, the rule in
full, and when to apply. Both school pages also show all professions as cards:
which fit your choices now, and what is still missing for the others.

A switcher at the top of every page leads to the others, by age. The profession
goes along.

It shows what is *possible* with your grades or your school route, never what
you *will become*.

**Status: M0 prototype with demo data.** All requirements and levels are
approximate and made up for this prototype. The one exception is
the admission to hbo and wo, by school profile on the onderbouw page and by
profile and exam subject on the bovenbouw page, checked against the Dutch
admission regulation (Ratho) of 1 September 2026, and the national dates to
apply on the bovenbouw page, checked on rijksoverheid.nl. See
[docs/methodology.md](docs/methodology.md) and [docs/sources.md](docs/sources.md).

Languages: Dutch, English, Ukrainian.

## Privacy

Four static pages, no backend. Each page stores nothing and sends nothing: no
accounts, cookies, local storage, analytics, ads, external fonts or network
requests. The grades and the chosen profession, on the school pages the level
and the profile, and on the bovenbouw page also the exam subjects, live only in
the part of the address after `#`. The hosting provider
serves the files and sees an ordinary page request, but never that state:
browsers do not send the part after `#`.

## Run

Requires Node.js in the version named in `.nvmrc` (now 26) and npm; the check
scripts and the demo recorder stop with an error on an older Node.

```sh
npm ci --ignore-scripts  # install exactly what package-lock.json lists, run no install scripts
npm run dev              # local dev server
npm test                 # unit tests (engine, data, translations, store, built CSP)
npm run typecheck
npm run build            # static site in dist/, works from any sub-path
```

## What CI checks

Every pull request and every push to `main` runs the same checks, so that we
ship the pages and nothing else:

- the repository, and every commit of a pull request, holds only files on an
  explicit list; every tracked file is text without an e-mail address, a path
  from a developer's computer, a private key or a private network address,
  except the animation above. That one must be a looping GIF in one fixed
  form, at most 2 MiB, 880x880 pixels, 400 frames and 60 s, in every commit
  that changes it: without the metadata that tools write (comments, XMP,
  colour profiles) and with nothing appended. The check cannot see data hidden on purpose in its
  pixels, its colour table or the fields the format leaves free; the reviewer
  looks at the animation;
- secret scan of the whole git history and of the built site;
- dependencies only from the npm registry, with integrity hashes and
  permissive licences; no known high or critical vulnerabilities at run time;
- commits carry only GitHub noreply addresses, no trailers but the
  maintainer's co-author line, Dependabot's sign-off and Dependabot's
  co-author line on its own commits, and no generated-by footers;
- the data file the site will read (`src/data/sourced.json`, written by the
  collector, still empty) holds only its closed grammar: the collector's gate
  checks it in Python, and a second check written apart from it checks it
  again in the job that installs no dependencies;
- the built site is audited in a separate job that installs no dependencies,
  so no package code can touch the audit: it holds the four pages
  (`index.html`, the path to a profession, `deuren.html`, all professions as
  cards, `onderbouw.html`, the school route, and `bovenbouw.html`, the route with exam subjects),
  their bundles and nothing else, stays within a size budget, contains no local paths, private
  addresses, e-mail addresses or keys, uses no browser feature that sends or
  stores data and no way to send data to its own host, keeps on each page a
  Content-Security-Policy that lets it load its own scripts and stylesheets
  and nothing else, and carries the licence notice of every package bundled
  into it;
- end-to-end tests in Chromium on that same audited build: the browser asks
  only for the pages and their own files, never with a query string, nothing is
  stored, no console errors, no serious accessibility findings, and the
  layout fits desktop and phone screens. A part of them runs in WebKit too, the
  engine of Safari and of nearly every browser on an iPhone.

Only then, and only from `main`, is that exact build deployed to GitHub Pages.
Details: [docs/ci.md](docs/ci.md). To report a problem: [SECURITY.md](SECURITY.md).

```sh
npm run check:tree && npm run check:lock && npm run check:links && npm run check:data
npm run build && npm run check:dist
npx playwright install chromium   # once
npm run e2e                       # end-to-end tests of dist/
```

## Layout

```
src/engine   pure TypeScript: scoring, what a press changes, school routes and ways, URL hash codec (+ tests)
src/data     subjects and professions (demo data, 3 languages) + validation test;
             sourced.json, the collector's weights (empty yet), and its typed loader
src/i18n     UI strings: nl.json, en.json, ua.json
src/ui       Preact components
docs         methodology, sources, how to contribute, what CI checks, demo.gif
scripts      CI checks: files, lockfile, commits, links, data, built site (+ tests);
             record-demo.mjs, which records docs/demo.gif (not run in CI)
e2e          end-to-end tests of the built site (Playwright)
collector    data collector (Python, standard library only): gate, emit, fetch in a sandbox, tests; no data yet
.github      CI workflow and Dependabot settings
```

## Licence

MIT, see [LICENSE](LICENSE). The built pages bundle Preact and Preact Signals
(MIT) into one script that all four pages load; their copyright and licence
notices open that shared script.
