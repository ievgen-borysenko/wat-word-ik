# What CI checks

The site makes a promise to children and parents: no accounts, no ads, no
analytics, no cookies or storage, and no network requests while any of its
four pages runs. CI exists to prove, on every change, that we ship the four
pages and nothing else: no
secrets, no passwords, no personal details, no files that do not belong there.

The workflow is [.github/workflows/ci.yml](../.github/workflows/ci.yml). It runs
on every pull request, on every push to `main` and when a maintainer starts it
by hand, with read-only access to the repository. Every third-party action is
pinned to a full commit hash. Six jobs, each starting on a fresh machine:

```text
build ──> audit ──> e2e ─────────> deploy
            │                       ^ ^ ^
            ├─────> e2e-webkit ─────┘ │ │
            └─────────────────────────┘ │
collector ──────────────────────────────┘
```

The deploy job needs the audit, both end-to-end jobs and the collector job, and
runs only for a push to `main`, or a run started by hand on `main`, of a public
repository.

## Who trusts what

The build job runs code from our dependencies: TypeScript, Vitest, Vite and
everything they load. A compromised dependency could rewrite anything on that
machine, the audit scripts and the sources included, so nothing that job checks
or leaves behind decides a release. It only builds and runs the unit tests.

The audit job installs and runs no project dependency. It uses Node and npm
from setup-node (no package cache is restored), git, and a gitleaks release
whose checksum is pinned. The job fails if a `node_modules` folder exists, and
the unit test `scripts/check-standalone.test.mjs` proves that every check
script imports only Node's own modules and other check scripts, and loads from
a folder with no `node_modules` anywhere above it. `npm audit` reads the
lockfile and asks the registry; it installs and runs nothing.

One thing passes from the build job to the audit job: the built site, as the
artifact `site-candidate`. It is untrusted input by design. The audit job
checks exactly those files (`check:dist` and the secret scan) and uploads
exactly those files as the Pages artifact; it takes no output, file or cache
from the build job. The download action neutralises `..` in archive entry
names, so the archive cannot write outside its folder, and the audit runs its
scripts with `node` from its own checkout.

What this does not cover:

- The build job, like every job, can upload artifacts to its own run. A forged
  second `github-pages` artifact makes the deploy refuse (two ids, see Job 4);
  the end-to-end jobs download the audited artifact by its id, not by name.
- The audit proves what the site cannot do (load anything but its own files,
  send or store data, carry private data), not that it is the build of the
  reviewed source. A compromised build dependency could still ship a different
  page that keeps every one of these rules. The end-to-end tests check the
  page's behaviour, not every word on it.

The collector job (Job 5) runs the collector's own tests with Python's
standard library and installs nothing. It takes nothing from the other jobs
and hands nothing on; its result only decides, with the others, whether the
deploy job runs.

## Job 1: build and unit tests

| Step | What it protects against |
|------|--------------------------|
| Show what decides the deploy | A deploy decision nobody can see: before anything is installed, the step prints the event, the ref and the repository's visibility, the three values the deploy job's condition reads (Job 4). |
| `npm ci --ignore-scripts` | Dependencies that differ from the reviewed lockfile, and install scripts running code on the build machine. |
| `npm run typecheck`, `npm test` | Broken code and broken scoring, translations, data or Content-Security-Policy. The unit tests also cover every check script, and `scripts/check-workflow.test.mjs` reads this workflow and pins: when the deploy job runs; that only the deploy job may write, every other job gets only `contents: read` (from the top-level `permissions`, or its own for the collector job), and no job may start a run; that every action is used by a full commit hash with its version in a comment; the collector job's steps, its pinned setup-python without a package cache, and that it installs and fetches nothing; that the audit job runs `check:data` once, before it downloads the built site; that nothing cancels a run on `main`; which history range each event checks; that the secret scan reads merge commits; that no step continues on error except the report-only audit of all dependencies (`continue-on-error: true`), that no condition runs a step after a failure except the one on the step of each end-to-end job that keeps the Playwright report of a failed run (`if: failure()`), and that no condition skips a check; that no line swallows a failure with `\|\| true`, `\|\| :`, `\|\| exit 0` or `set +e`, and the audit of the built site fails when `check-dist.mjs` fails; and that the id of the audited artifact goes from the audit job's upload to the two end-to-end jobs, which download the artifact by that id, and to the deploy job's check, while deploy-pages gets no inputs, so it deploys the `github-pages` artifact that the check compared; that the WebKit job is the end-to-end job line by line, comments included, except for the names, the browser and the Playwright project; that every job has a time limit of at most 30 minutes, the same for both end-to-end jobs; and that every spec that project lists in `playwright.config.ts` is the name of a spec file directly in `e2e/`, since Playwright passes over a name that matches nothing. A step that hides a failure in any other way is left to review. |
| `npm run build` | |
| Upload as `site-candidate` | Hands the built site, hidden files included, to the audit job. |

## Job 2: audit (no dependencies installed)

| Check | What it protects against |
|-------|--------------------------|
| No `node_modules` | A dependency installed into the job that audits. |
| `npm run check:tree` | Files that do not belong to the program: settings of personal tools, editor folders, notes, dumps, scratch files. Every tracked file must match the list in `scripts/check-tree.mjs`, and so must every path that a commit of the pull request adds, copies or renames to (on a push to `main` or a run started by hand: any commit in the history), even when a later commit removes it again. Symlinks, submodules, executable files and files that are not UTF-8 text (binary data, UTF-16) are refused, with one exception: `docs/demo.gif`, the animation in the README, must be a GIF animation in the one form that `parseGif` in `scripts/check-tree.mjs` describes, at most 2 MiB, 880x880 pixels, 400 frames and 60 s for one pass: the GIF89a header; the screen descriptor with one global colour table and no pixel aspect ratio; one loop extension (NETSCAPE2.0) that loops forever, before the first image; frames that each have a delay of at least 0.02 s and an image inside the screen, without a colour table of its own, whose compressed data decodes to exactly its pixels; and the trailer as the last byte. That keeps out the blocks that tools add on their own (comments, plain text, XMP and other metadata, colour profiles, any other application data) and anything appended after an image's data or after the file, and it bounds the size of the file and of each frame, the number of frames and the running time. It does not keep out data hidden on purpose: in the pixels, in colour-table entries that no pixel uses, in the fields the parse leaves free (in the screen descriptor the background colour index, the colour resolution, the sort flag and the size of the colour table; in each frame the delay within the caps, the transparency flag and the transparent colour index, the disposal method, the image's position and size inside the screen, the interlace flag and the LZW code size) or in how the pixels are coded (where clear codes go, how the data is split into sub-blocks, one zero byte after the end code or none). That is for the reviewer, who looks at the animation, and for the caps. The same parse reads every version of the file that a commit of the range writes (see below). The animation gets no text checks, and the secret scan does not read binary files. No tracked text file may contain an e-mail address, a path from a developer's computer, a private key or a private network address (RFC 1918), and files other than code may not name a host under `.local`, `.lan` or `.internal`. Loopback addresses (`127.0.0.1`, `localhost`) are allowed in the repository on purpose: they are the same on every machine and the test setup serves the site on one; the built site may not contain them (`check:dist`). |
| Secret scan of the full git history and the working tree (gitleaks, a pinned release whose checksum is verified) | A key, token or password committed now or in any earlier commit. A merge commit is read as its changes against its first parent (`--diff-merges=first-parent`): `git log -p` shows no diff for merges by default, so what a merge resolution added would go unscanned. Inline "allow" comments are ignored, and a gitleaks config or ignore file fails the step until the step is updated with it. |
| `npm run check:lock` | A dependency downloaded from anywhere but the public npm registry, a dependency without a sha512 integrity hash, and a runtime dependency (any package not marked dev-only, so optional ones and those npm marks `devOptional` count) under a licence outside MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0 and 0BSD. The same runtime packages must have their licence notice in the built site (`check:dist`). |
| `npm audit --omit=dev --audit-level=high` | A known high or critical vulnerability in a runtime dependency. A second, full audit of all dependencies only reports. Both read the lockfile; nothing is installed. |
| `npm run check:commits` | A personal e-mail address or a stray line in a commit. Author and committer must be personal GitHub noreply addresses, GitHub's own noreply address (web merges) or Dependabot; any other bot is refused. The message may contain no other address. Trailers: `Co-Authored-By` only with the maintainer's own co-author account, or with Dependabot (`dependabot[bot]` and its own noreply address, as GitHub writes it when it squashes a Dependabot pull request) on a commit whose author address is Dependabot's, `Signed-off-by` only as Dependabot's sign-off; any other key or value, and a trailer without an address, is refused, and so is any line that looks like a generated-by footer. A pull request checks its own commits; a push to `main` and a run started by hand check the whole history, so a cancelled run never leaves a commit unchecked. |
| `npm run check:links` | Links in the Markdown files at the top of the repository and in `docs/` that point to files that do not exist. |
| `npm run check:data` | Data the site will read that leaves its grammar. The collector's gate (Job 5) checks every file before the collector writes it; this is the second check, written apart from the gate in Node with Node's own modules only, of the files that the collector's `emit` writes: `src/data/sourced.json`, the file the site will read, and the synthetic fixture's `expected.json`. It refuses what the gate refuses in such a file, with the gate's rule ids: bytes outside printable ASCII, tab and line feed; addresses, markup, backticks and backslashes; JSON that is not strict; keys, types, ranges, caps and patterns outside the shape; phrasing of an embedded instruction in an id or a version; weights without a source; any form but the canonical one. Each finding names the file, line, column and rule, never the file's text. Its unit test compares its grammar with the gate's ([collector.md](collector.md), "The second check"). |
| `check:dist` on the downloaded `site-candidate` | See below. |
| Secret scan of the built site | A secret that reached the build output. |
| Upload as the Pages artifact | Only the files just audited. The job reports the artifact's id for the next jobs. |

What the history checks cover: `check:tree` and `check:commits` read every
commit of a pull request, because GitHub keeps those commits visible with the
pull request even after a squash merge. They check each commit's paths, author,
committer and message, and `check:tree` parses every version of
`docs/demo.gif` that a commit writes, whether it adds, changes, copies or
renames the file to that path, or a merge writes a version that none of its
sides had: the secret scan does not read binary files, so nothing else would.
The content of any other file that a later commit replaces is covered only by
the secret scan (gitleaks reads every commit): the e-mail, local-path and host
checks read the files as they are now. A personal address added in one commit
and removed in the next stays in that pull request's history unless it looks
like a secret.

A known limit of the history checks: a run reads the commits that the pull
request holds when the run starts, so a version of a branch is checked only
when a run on it gets to these checks. A version that no run got to, and that
a force-push then took out of the pull request, is never checked. That
happens, for example, to a version pushed before the pull request was opened
(CI does not run on pushes to branches other than `main`), to one pushed
while the pull request had a merge conflict (GitHub runs no `pull_request`
workflow then) and to one whose run a newer push cancelled before the checks.
GitHub can keep such commits reachable by their hash all the same, so
contributors run the checks before every push ("Check before every push" in
[contributing.md](contributing.md)).

A known limit of `check:commits`: an author or committer is judged by the
form of the address. An account without the `[bot]` suffix passes as a person,
whatever it is used for; who may author commits is decided in review.

`check:dist` audits the built site, the exact files that will be published:

- **Only expected files:** the four pages, `index.html` (the path page),
  `deuren.html` (all professions as cards), `onderbouw.html` (the onderbouw view) and
  `bovenbouw.html` (the bovenbouw view), and the JavaScript and CSS bundles in
  `assets/`. All four pages must be there: a build without one of them is
  refused. Source maps, hidden files, documents, JSON dumps, tests, images and
  any other page are refused, and so is any file that nothing links to (except
  `index.html`, the entry; `deuren.html`, `onderbouw.html` and
  `bovenbouw.html` must be named by a script).
- **Size budget:** JavaScript up to 180 kB, CSS up to 40 kB, the whole site up
  to 400 kB. The measured sizes are printed on every run. The JavaScript
  budget counts all bundles together, and the texts of every page in all
  three languages sit in one shared bundle. It was raised from 150 kB to
  180 kB with the fourth page, which took all JavaScript from 142.5 kB to
  168.6 kB (+26.1 kB): the main shared bundle +17.2 kB (the new texts in
  three languages, 15.7 kB as minified JSON, plus the typed admission rules
  and the shared engine code), the bovenbouw entry 5.6 kB, the onderbouw
  view's components, moved from its entry into a bundle that both school
  views share, +3.2 kB, and the other bundles +0.1 kB.
- **Nothing private inside:** no paths from a developer's computer (home
  folders on macOS and Linux, Windows drive and network-share paths), no local
  or private network addresses or host names, no private keys, no source map
  comments, no e-mail address of any kind, and no web addresses except XML
  namespaces and this repository; addresses without a scheme (`//host/path`)
  are refused too.
- **No way to send or store data:** the JavaScript may not use any browser
  feature for network requests, storage (cookies, local and session storage,
  IndexedDB, Cache Storage, the origin file system) or workers, nor build code
  from text at run time. Nor may it send data to the page's own host without
  them: no `Image` or `Audio` objects, no writes to `location` or calls of
  `open()`, no direct writes of URL properties (`src`, `href`, `srcset` and the
  like), no `src`, `srcset`, `poster`, `ping` or `formAction` in element props,
  and no string that starts a query string (`"?key="`, `"/page?key="`). An
  `href` in element props is refused too, with one exception: the links
  between the pages, which every page renders through one component. Each
  must have the exact shape the build writes, a template with the page
  (`./`, `deuren.html`, `onderbouw.html` or `bovenbouw.html`), a literal `#`
  and one name
  (`` href:`deuren.html#${t}` ``). The page must be on the list
  `VIEW_LINK_PAGES`, whatever the shape check accepts, and the scripts may
  name each page at most once, so they hold at most four such links; a
  second link is reported with the file and position of both. Everything after a `#`
  is the fragment, which the browser never sends to a host, so that link
  carries nothing off the page, whatever the name holds. The end-to-end request guard (Job 3
  below) still refuses any request with a query string, for the links the
  tests follow. What this scan cannot see is listed in the comment above
  `REQUEST_SINKS` in `scripts/check-dist.mjs`: names assembled at run time,
  aliases of `open` or `location`, a query written with
  `history.replaceState`, a link written as markup text.
- **Locked-down pages:** each page must carry a Content-Security-Policy that
  lets the page load its own script and stylesheet and nothing else:
  `default-src 'none'`, `'self'` only in `script-src` and `style-src`, images
  only as `data:` URLs (the icon), `base-uri 'none'` and `form-action 'none'`,
  and no other source anywhere. It must load nothing from another site, have
  no inline scripts or event handlers, and no local URL with a query string.
- **Licence notices:** the built site bundles the code of the runtime
  packages (Preact and Preact Signals, all MIT), whose licences ask that their
  copyright and permission notice go with every copy. The build writes them as
  one comment at the top of the script that holds that code (the chunk the
  pages share), from each installed package's own
  licence file: name, version, licence and copyright lines of each package,
  then each distinct licence text once. An update of a dependency therefore
  brings its own notice, and the build fails when the bundle holds code from
  a package that is not a runtime package of the lockfile. `check:dist` reads
  the lockfile of its own checkout (the same runtime packages as `check:lock`)
  and refuses the site when one of them is missing from the notice at its
  locked version and licence, has no copyright line or no licence text, or,
  for MIT, a text without the sentence that asks for the notice; a notice for
  any other package or version is refused too. The comment passes every
  content check above and counts towards the size budget. What the audit
  cannot see, since it installs no package: whether the copyright lines and
  texts are the packages' own. A licence file that holds an e-mail or a web
  address, as in the common form `Copyright (c) Name <address> (https://...)`,
  builds without complaint and then fails `check:dist` under its rules for
  e-mail and web addresses. That stop is deliberate: the published files carry
  no address of any kind, and the notice gets no exception. When a dependency
  update brings such a file, its pull request stays red and is not merged as
  it is. Either keep the current version (close the pull request and add an
  `ignore` entry for that version to `.github/dependabot.yml`), or decide in a
  pull request of its own how the build writes that package's notice, so that
  the published copy still carries its copyright line and licence text but no
  address. The check stays as it is.

## Job 3: end-to-end tests

This job downloads the Pages artifact by the id the audit job reported (it
does not build again), serves it locally and drives it in Chromium with
Playwright, at desktop size (1280x800) and phone size (375x812):

- **No traffic, no errors:** during every test, the browser makes only plain
  GET requests: the pages (`/`, `index.html`, `deuren.html`,
  `onderbouw.html`, `bovenbouw.html`) as documents,
  the files in `assets/` as a script or a stylesheet, never with a query
  string, each answered with the right content type (the local server
  answers an unknown path with the page, so a status of 200 alone proves
  nothing). No WebSockets, no console errors,
  no Content-Security-Policy violations. `e2e/guard.spec.ts` checks the guard
  itself: it makes the page send its grades in an image request, navigate to
  `/?x=1` and load its own file as an image, and expects the guard to report
  each of them.
- **No storage:** on the path page after every filter, a profession, every −
  and + button, Back, another profession, "How it works" and the language
  switch, on the page with all professions after the same filters, every − and +
  button in "Mijn cijfers", "How it works" and the language switch, on the
  onderbouw view after every level and profile button, the keyboard, a card,
  the dialog and the language switch, and on the bovenbouw view after the
  same and every subject box, there are no cookies, nothing in local
  or session storage, no IndexedDB databases, no service workers, no caches
  and nothing in the origin private file system.
- **It works:** the path page (`e2e/path.spec.ts`): the cards and their filter,
  a card opens the path, Back returns to the card with the grades kept, links
  written by the earlier first page still open with their grades, the way can be
  walked to its end, and the buttons stop at 1 and 10. With all grades 4, 5, 6
  and 7, for every profession, each press on − and + changes a text that is in
  view, the steps shown are the ones the engine computes, and no press moves
  the buttons. No lock, no
  closed state and no verdict in any language. The switcher (`e2e/nav.spec.ts`)
  stands on every page, shows where the child is, and carries the grades and
  the profession between the two pages for groep 6-8, the level and the profile
  between the two school pages, and between those pairs only the chosen
  language. Shared parts (`e2e/smoke.spec.ts`): the state in the address
  survives a reload, the language goes into the address only after it was
  chosen on the page, a card and the "How it works" dialog (from the header and
  from the footer) open, carry a heading, close with Escape and give focus back.
  The page with all professions (`e2e/cards.spec.ts`): for ten sets of grades every
  card says the steps the engine computes, with its subjects, in the order of the
  steps. With all grades 4, 5, 6 and 7, each press on − and + in "Mijn cijfers"
  changes a text that is in view besides the grade, the line with what it did lies
  whole on the screen, "Nu erbij" stands there exactly when a profession was added,
  and all cards follow the engine. No press moves the buttons, also not the one that
  adds seven professions, on wide screens, phones and very low screens, in all
  three languages. A card opens the path of its profession with the same
  grades, old links apply their state, and the switch to the path page and back
  keeps the address after `#`. No lock, no closed state, no doors and no verdict in
  any language. The onderbouw view
  (`e2e/onderbouw.spec.ts`): the doors and the counts per profile for a level
  and a profile, the level and profile buttons (also with the arrow keys,
  Home and End) change them, a vmbo direction closes no mbo door, the state
  survives a reload and a hash change and drops what is not its own, and the card
  gives focus back to its door. The bovenbouw view
  (`e2e/bovenbouw.spec.ts`): the doors and counts without a profile or
  subject, the subject boxes change doors, counts and address (with the
  keyboard too: each box is a tab stop that Space toggles), a `#` cell names
  the profiles that admit, wo from havo is one step when the subjects meet
  the vwo rule, a vmbo level hides the boxes and keeps the subjects out of the
  address, the state survives a reload and a hash change and drops junk and
  other pages' keys, the card names the programme, the pupil's own line, the
  rule for every profile and the dates to apply (none for a job without a
  diploma) and gives focus back, and the language switch.
- **Grades from a link:** the notice appears when a link with grades is opened,
  not after a reload. It stays until it is closed, so nothing moves under a
  finger. Switching views brings it along until the first change of a grade, and does
  not bring it up for the user's own grades, both ways; Back from a link pasted into
  an open page brings back the grades from before it, without the notice, also
  in one jump after a reload, and Forward brings the link's grades with it; the
  view-switch marker (`v=1`) is gone from the address once the page has loaded.
- **Accessible:** no serious or critical findings (axe) on the two school pages, an
  open card and the "How it works" dialog, in Dutch, English and Ukrainian; on the
  two pages for groep 6-8 no findings at all, with the link notice and with "Mijn
  cijfers" open and closed.
- **Fits the screen:** never any sideways scrolling. On the two pages for groep 6-8
  no text is smaller than 14 px and no button or link smaller than 44 px, at 390x844
  and 320x700 and on wider screens, with "Mijn cijfers" open and closed; at those
  phone sizes all ten grades fit the screen, and on a lower screen they scroll under
  the lines that say what a press did. The onderbouw and
  bovenbouw views may scroll down; on desktop
  (1280x800, 1366x768, 900x700), on a tablet (768x1024) and on phones nothing
  on them reaches past the right edge, in all three languages, and an open
  bovenbouw card does not scroll sideways at 320px. The phone checks run on
  all four pages a second time with a wide system font (Verdana or DejaVu
  Sans); on the onderbouw and bovenbouw views the desktop sizes do too, since
  a wider Linux font once pushed the onderbouw view past the edge at 900px.

Data sent to the page's own host (for example the grades in the query string
of an image request, which the host's logs would keep) is stopped in three
places: `check:dist` refuses the code that would do it, the CSP makes the
browser block every image, media, font, frame and object load, and the guard
refuses any request with a query string. The limit: a navigation (`location.href
= "?x"`, a link the user follows) is not a load, and a CSP cannot block it. For
navigations only the static scan and the guard remain, and the guard sees only
what the tests do.

Some of these tests run in WebKit too: in CI in a job of its own (Job 6), and on your
own machine with `E2E_WEBKIT=1 npm run e2e` where that browser is installed (`npx
playwright install webkit`).

Playwright downloads Chromium, and WebKit in Job 6, from its own download server
over HTTPS, without a checksum we pin. We accept that: each of the two jobs holds
only a read-only token and no stored secrets, and has no permission to deploy. A
compromised browser could, in theory, use the job's access to this run's artifacts to
swap the site that is about to be deployed; the deploy job therefore refuses any
artifact other than the one the audit job uploaded (see below).

Both end-to-end jobs stop after 30 minutes. The suite grows with the school pages:
the Chromium job takes 8 to 11 minutes now and 15 to 19 are expected with them, and since the
deploy needs both jobs, a slow machine must not look like a failure.

## Job 4: deploy

Only after the audit, both end-to-end jobs and the collector job pass, only
for a push to `main` or a run started by hand on `main`, and only while the
repository is public, the artifact is deployed to GitHub Pages. The job first
checks that the run is for `refs/heads/main` exactly, then that the run's
`github-pages` artifact has the id that the audit job reported for its upload,
so exactly the audited and tested files go out. This job alone may write to
Pages, and it signs in with a short-lived token from GitHub, not a stored
secret.

The job's condition reads the event name, the ref and the repository's
visibility from the run's event; the build job prints all three. Two rules of
GitHub's expressions shape it. A value missing from the event counts as equal
to `false`, so the condition asks for the visibility `public` rather than for
"private is false". Strings are compared without regard to case, so
`refs/heads/Main` would pass the condition; the first step therefore compares
the ref again, exactly, in the shell.

Runs started by hand. A maintainer can start the workflow on any branch or
tag: on the Actions tab choose CI, then Run workflow, or run
`gh workflow run ci.yml --ref main`. The workflow takes no inputs, and such a
run does everything a push run does. It has no pushed range of commits, so
`check:tree` and `check:commits` read the whole history of the commit it runs
on, as a push run does: that history is what the public repository and the
deployment stand on. It deploys only on `main`; on any other branch or tag the
deploy job is skipped. On `main` it shares the concurrency group of the push
runs: a run that has started is never cancelled, and a run still waiting for
an earlier one is replaced by a newer one, which then checks and deploys the
newer `main`.

Who can start one, and why that widens nothing: starting a run needs write
access to the repository, the same access that pushing a branch needs. A run
started by hand uses the copy of the workflow on the ref it runs on, and so
does a pull request from a branch of this repository; someone who can push a
branch can already run any workflow they write there, and such a workflow can
deploy to Pages. So the boundary is write access, which only maintainers
hold, together with review of every change to the workflow before it reaches
`main`; a run started by hand does not move it. This file's condition stops
every ref other than `main` that carries this version of the file. The rule of
the `github-pages` environment that only `main` may deploy (see "Settings for
the switch to public") is recommended on top, and it does less: it holds back
a job that names `github-pages` as its environment, as this workflow's deploy
job does. A changed copy on another branch can name another environment:
deploy-pages accepts one, though it advises against it
([deploy-pages, "Security Considerations"](https://github.com/actions/deploy-pages#security-considerations)),
and the first run that names an environment creates it, without protection
rules
([Managing environments for deployment](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)).
No job of this workflow holds `actions: write`, so no job, and no dependency
running in one, can start a run.

Re-runs. A re-run keeps the original run's event: the same commit and ref
([Re-run workflows and jobs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs))
and the same event payload, which GitHub stores with the run so that a re-run
behaves like the original
([changelog, 30 September 2019](https://github.blog/changelog/2019-09-30-github-actions-deterministic-re-runs-for-workflows)).
The repository's visibility is part of that payload: the deploy job of a run
that started while the repository was private is skipped however often the run
is re-run, also after the switch. Start a new run by hand on `main` instead.

Re-running only the failed jobs keeps the result of the jobs that passed: when
the deploy or an end-to-end job is re-run, the run still holds one
`github-pages` artifact with the id the audit job reported, and the deploy
goes ahead. That deploy publishes the site of the run's own commit, so re-run
a deploy only while no newer run on `main` has deployed since; otherwise it
puts the older site back. Settings, Pages links to the run that deployed
last. "Re-run all jobs" after a successful audit makes the audit job upload a
second `github-pages` artifact to the same run, or fail on the name the run
already holds. Either way nothing is deployed: a failed upload stops the run,
and with two artifacts the check refuses. Start a new run by hand on `main`
instead, or, under the same condition, delete the older artifact on the run's
page and re-run the failed deploy job. The Playwright report of a failed end-to-end
job has the number of the attempt in its name, so a re-run that fails again adds its
own report.

What the check does not close: it runs one step before the deploy action, and
deploy-pages again picks the artifact by name. In the seconds between the two
steps only the pinned configure-pages action runs, and no other job of the run
is still running, but a token taken from an earlier job of the run (see the
browser risk above), if GitHub still accepts it then, could swap the artifact
inside that window. The check turns a swap at any time before the deploy into a
swap within those few seconds; it does not make it impossible.

## Job 5: collector (offline)

The collector (`collector/`, see [collector.md](collector.md)) is Python with
the standard library only. This job checks out the repository without keeping
its credentials, sets up the Python version in `collector/.python-version`
with the pinned `actions/setup-python` (no package cache), and runs, each with
`python -I -S -B` (`-I`: Python ignores its own `PYTHON*` environment
variables and keeps the user's site-packages and the script's folder off the
path, while other variables such as `TMPDIR`, `HOME` or the locale are still
read; `-S`: no site-packages; `-B`: no bytecode files):

| Step | What it protects against |
|------|--------------------------|
| Unit tests (`unittest`) | A gate that lets a planted sample through or reports the planted text, an `emit` whose output depends on row order or the hash seed, a collector module that imports anything beyond the standard library it needs, or a network module outside the fetch stage and the probe; a fetch stage that follows http, a host the lock does not list or another host, or keeps a body of another size, hash or type (tested against an HTTPS server the tests start on the loopback interface, with throw-away certificates made by `openssl`, which the runner must have: without it these tests fail here instead of being skipped); a launcher that would start a stage without a sandbox, or after a probe that saw an action succeed that the profile must refuse (a made-up probe result), or that passes its environment on to the child; and tests that write outside their own temporary folders (in the ways that [collector.md](collector.md) lists under "Run it"). The tests of the real sandbox need `sandbox-exec`, which only macOS has: they are skipped here, and [collector.md](collector.md) ("Where it is proved") lists what only a run on macOS proves. |
| Self-test | A gate rule that no longer refuses its planted samples: if one gets through, or the clean sample is refused, the gate refuses everything and the step fails. |
| `emit --check`, on the synthetic fixture and on the site's set | An emitted file that is not what its tracked inputs give, byte for byte: the fixture's `expected.json`, and `src/data/sourced.json`, the file the site will read, which has no inputs in this version and must therefore be the empty file (no source, no weights). |

It installs no package and no step fetches a source; setup-python itself may
download the Python build from GitHub when the runner image lacks it. The job
needs no other job and has only `contents: read`. The deploy job needs it, so a
failure stops the deploy; it stops a merge only once **Collector (offline)** is
a required status check of `main`, a repository setting that the maintainer
adds after the pull request that brings this job has merged (step 4 of
"Settings for the switch to public").

## Job 6: end-to-end tests in WebKit

Job 3 uses only Chromium. Many children will open the site on an iPhone, and WebKit,
the engine of Safari and of nearly every browser on an iPhone, lays out text, gives
focus to a tapped button and limits changes of the address differently. A page that
ignores a press or moves its buttons only there would pass Job 3.

This job is Job 3 with another browser: the same steps on the same audited artifact,
with Playwright's `webkit` project, at the size of an iPhone (390x844). It runs the
specs that `testMatch` of that project lists in `playwright.config.ts`; the checks for
wide screens skip themselves there.

- **A job of its own:** it runs next to Job 3, so it adds to the time of a run only
  where it is the slower of the two, a failure says which browser it is about, and the
  required check **End-to-end (built site)** keeps its name and meaning.
- **The browser:** `npx playwright install --with-deps webkit` takes the WebKit build
  that belongs to the Playwright version in the lockfile, and the system libraries it
  needs from Ubuntu's package archive, in the versions the archive has that day. Neither
  is cached; the only cache is npm's download cache, as in Job 3, and `npm ci` checks
  what it takes from there against the lockfile.
- **The deploy waits for it.** Otherwise a page that fails on an iPhone would be
  published first and reported after. It also keeps true what Job 4 says about its
  artifact check: no other job of the run is still running then.
- **What it does not prove:** Playwright's WebKit on Linux is not Safari on an iPhone.
  It has the same engine, but other fonts, no real touch screen, and no browser bars
  that change the height of the page.

A failure stops the deploy at once; it stops a merge only once **End-to-end in WebKit
(built site)** is a required status check (step 4 of "Settings for the switch to
public").

## Dependency updates

Dependabot proposes updates weekly for npm packages and for the pinned actions
(setup-python of the collector job among them),
grouped and few at a time. A new release waits 7 days before it is proposed
(security updates do not wait), so a broken or malicious release has time to be
noticed and withdrawn. Each update is a pull request and goes through all of
the checks above.

## Node version

`.nvmrc` holds only the major version (`26`). CI takes the newest 26.x
available, so Node security releases arrive without a commit; Dependabot does
not update `.nvmrc`, and an exact version would go stale. The cost: two runs a
few weeks apart may use different patch versions of Node.

`@types/node`, the types of Node's own modules, follows the same major
version. Dependabot proposes its minor and patch releases but no new major
(an `ignore` rule in `.github/dependabot.yml`): the major versions in
`.nvmrc` and of `@types/node` are raised together by hand, in one change.

## Settings for the switch to public

These are repository settings, not files, so CI cannot check them. Until the
switch nothing deploys: every run sees a private repository.

Before the day, while the repository is still private, start a run by hand on
`main` once (`gh workflow run ci.yml --ref main`). It must pass with the deploy
job skipped, and the build job's first step must print
`event: workflow_dispatch; ref: refs/heads/main; repository visibility: private`.
That proves the trigger and every check; only the deployment is left.

On the day of the switch, in this order:

1. **Visibility.** Settings, General, Danger Zone: change the visibility to
   public. Nothing deploys yet: no run has seen a public repository, and a
   re-run of an earlier run never will (see "Re-runs" above).
2. **Security.** Enable **private vulnerability reporting** (the only channel
   in [SECURITY.md](../SECURITY.md)).
3. **Pages.** Set the source to **GitHub Actions**. Then, under Settings,
   Environments, open `github-pages` (create it with that name if it is not
   there yet) and limit **Deployment branches and tags** to the branch `main`.
   GitHub and deploy-pages recommend this rule. It holds back every job that
   names `github-pages` as its environment, this workflow's deploy job
   included, on any ref but `main`; a job that names another environment is
   not held back by it (see "Who can start one" under Job 4).
4. **Branch protection for `main`.** Require a **pull request** before merging
   (no direct pushes), and require the status checks **Build and unit tests**,
   **Audit (no dependencies installed)** and **End-to-end (built site)**.
   After the pull request that adds the collector job has merged and the job
   has passed on `main`, add **Collector (offline)** to the required checks
   too; until then a failure of that job stops the deploy but not a merge.
   The same goes for **End-to-end in WebKit (built site)** (Job 6).
   Pull requests: allow **squash merging only** (no merge commits, no rebase
   merging), so `main` gets one commit per pull request and none of the
   intermediate ones. Keep the default commit message, not the pull request
   description: a Dependabot description quotes upstream release notes, and
   those may hold addresses. The squash commit is written on github.com and is
   checked only by the push run after the merge, so before confirming, remove
   any `Co-authored-by` lines GitHub added for other authors of the branch.
   The one for Dependabot on its own pull request may stay: the check accepts
   it on a commit that Dependabot authored.
5. **First deployment.** Start the workflow by hand on `main`: Actions, CI,
   Run workflow, branch `main` (or `gh workflow run ci.yml --ref main`). The
   build job's first step must now print `repository visibility: public`, and
   the deploy job must run, not be skipped.
6. **Check the page.** Open the address the deploy job shows (Settings, Pages
   shows it too): the page loads, a tap on a profession shows the way to it, and
   `curl -sI` on the address answers `200`.

## Running the checks locally

```sh
npm ci --ignore-scripts
npm run check:tree -- --range origin/main HEAD
npm run typecheck && npm test
npm run check:lock && npm run check:links && npm run check:data
npm run check:commits -- origin/main HEAD
npm run build && npm run check:dist
npx playwright install chromium   # once
npm run e2e                       # tests the built site in dist/
npx playwright install webkit     # once
E2E_WEBKIT=1 npm run e2e -- --project=webkit
python3.14 -I -S -B -m unittest discover -s collector/tests -t collector
python3.14 -I -S -B collector/run.py selftest
python3.14 -I -S -B collector/run.py emit --check --set fixture
python3.14 -I -S -B collector/run.py emit --check --set site
```
