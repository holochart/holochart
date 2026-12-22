# Holochart docs site backlog

Open work on the docs site (`apps/docs`, https://mk7s.dev/holochart/): bringing it up to date, and
keeping it that way. Everything else is in [backlog.md](backlog.md), whose
[rules and field meanings](backlog.md#how-to-use-this-file) (P0 to P2, S to L, who) apply here too.

Written 2026-12-22 against `17f81f44`. The generators, page lint and quality report were run on
that commit. The live site was only checked for its home page and `llms.txt`.

## Where things stand

- **The live site is behind `main`.** Its home page loads, but `llms.txt` doesn't. The docs deploy is
  skipped on every push until the owner switches it on (REL-7).
- **The docs on `main` are ahead of npm.** They describe `main`, while the install command gives
  readers `0.1.0-alpha.0`. Deploying makes that gap public.
- **The structure is sound.** 200 pages: 194 complete, 5 draft, 1 stub. Page lint and every hard quality
  gate pass: no dead internal links, every attribute described, and all 469 checked snippets
  compile.
- **What goes stale is what nothing checks:** claims in prose, version numbers, external links,
  dated demos, and compatibility tables that a build regenerates but nobody has to commit.

## Order of work

1. **Correct:** PROOF-1 (in backlog.md), then FRESH-1.
2. **Ready to deploy:** FRESH-2 and KEEP-1, then REL-7 (in backlog.md).
3. **Keep it that way:** KEEP-2 to KEEP-5.
4. The rest by priority.

FRESH-1 and FRESH-2 have to be done before REL-7, so treat them as part of the REL epic when you
apply backlog.md's order of work.

## Docs work that stays in backlog.md

Listed so it isn't added here a second time.

| Story                                                                 | What it covers                                          |
| --------------------------------------------------------------------- | ------------------------------------------------------- |
| [PROOF-1](backlog.md#proof-1--correct-pages-that-are-wrong-today)     | Pages, README and agent skill that make false claims    |
| [REL-7](backlog.md#rel-7--deploy-the-docs-with-pull-request-previews) | Production deploy and pull request previews             |
| REL-3, REL-4                                                          | Publishing; the install pages change with them (KEEP-3) |
| PROOF-2, PROOF-5                                                      | New benchmark numbers; the "Not verified" table rows    |
| SHARE-1                                                               | The missing `/guides/hosted-rendering` page             |
| API-1                                                                 | `extending/component-plugin.md`, the only stub page     |
| FRAME-1                                                               | `guides/frameworks.md`, a draft (deferred)              |
| SPLIT-4                                                               | The "Choosing an import" page                           |

---

## Epic FRESH: bring the site up to date

### FRESH-1 — Stale claims that PROOF-1 doesn't list

**P0 · S · agent** · After PROOF-1, or in the same pull request

- `.vitepress/llms-index.md`, the source of `llms.txt`, tells agents that tile maps are not
  supported. `/guides/tile-maps` documents them.
- `roadmap.md`: "What comes next" still lists React, Vue, Svelte and Angular wrappers, which are
  deferred. Shorten the page so that it links to the backlogs instead of repeating them.
- `getting-started/installation.md` and `roadmap.md` say 16 packages. That is right for
  `0.1.0-alpha.0`; `main` has 19. Say which release the number belongs to.
- `README.md` loads the scripts from `@mk7s/holochart@0.1`. By `releasing.md`, that range doesn't
  match prereleases, so the links don't work until `0.1.0` is out. Pin `0.1.0-alpha.0`, as the
  docs pages do, and check the links from the public CDN.

**Done when** each statement matches the code or names the release it is about.

### FRESH-2 — Say which version a page describes

**P0 · M · agent, owner picks the approach** · Before REL-7

Readers install `0.1.0-alpha.0`, but the pages describe `main`: SVG, PDF and PowerPoint export and tile maps, for
example, are not in that release. Options:

- **Recommended:** a site-wide notice, driven by `release-state.ts`, that says the docs describe the
  next release and links to the "Unreleased" part of the changelog. Add a "since" badge to features
  the published version lacks.
- Or deploy only from release tags. The site then always matches npm, but fixes to pages wait for a
  release.

**Done when** a reader who runs the install command can tell which documented features they have.

### FRESH-3 — Finish or hide the draft pages

**P1 · S · agent**

`guides/sharing.md`, `guides/sharing-stats.md` and `open/index.md` are drafts. The two sharing pages
describe a hosted service that doesn't run (decision 4 in backlog.md). Split what works from a link
alone from what needs the service, label the second part, and mark the pages complete.

**Done when** the only draft or stub pages left belong to API-1 and FRAME-1.

### FRESH-4 — Dated demos

**P1 · M · agent, owner decides per demo**

`demos/close-races-2026.md` is a snapshot from 2026-10-28 and `demos/election-2026.md` was also
written before the vote on 2026-11-03. Both still speak of the election as upcoming.
`index-funds`, `tqqq-soxl` and `openrouter` are snapshots too.

Recommended: turn the two election demos into archives, with a line at the top saying so and past
tense in the text, instead of adding results. Give every data demo a visible "data as of" date.

**Done when** no demo presents a past event as upcoming, and each states its data date.

### FRESH-5 — Trim the redesign evidence

**P2 · S · agent, owner approves the deletion**

`docs/site/` holds 17 MB of screenshots and measurements from the October redesign. Its content
audit is out of date (166 pages and 786 gallery entries, dated 2026-10-09). Keep the notebook
evidence, which the gallery manifest and `check:site` refer to, and the unfinished items of
`wave3/launch-checklist.md`. Remove the rest and the parts of `apps/docs/README.md` about it.

**Done when** everything left in `docs/site/` is either read by a check or still to be done.

### FRESH-6 — Watch people use the site

**P2 · M · owner** · From `docs/site/wave3/launch-checklist.md`

Five first-use sessions, none held so far: find a fitting example, then draw it. File what gets in
the way as stories here. Screen reader testing is PROOF-4.

### DOCS-1 — Lead with smaller imports

**P1 · S · agent** · Was: adversarial 3. README and `installation.md` start with the full bundle.
Check what is left once SPLIT-2 (#96) lands; it edits `installation.md`.

### DOCS-2 — Versioned docs

**P2 · M · agent, owner picks hosting** · Was: V2-I2. When there is a second version worth keeping.
Release criterion S8 asks for it by 1.0.

---

## Epic KEEP: keep it up to date

### KEEP-1 — Check the live site after each deploy

**P1 · S · agent** · Before or with REL-7

Nothing looks at the site after a deploy, so nothing reports when the live copy falls behind. Publish
the commit in a small file with the build. After the deploy, and once a day, check that file, the
home page, a chart page, `llms.txt`, a schema file, a gallery thumbnail, the shared viewer and a 404.
Report through `nightly-failure.yml`, as the other scheduled workflows do.

**Done when** a failed or skipped deploy opens an issue within a day.

### KEEP-2 — Fail on generated tables that weren't committed

**P1 · S · agent**

`gen:compat` and `gen:galleries` rewrite checked-in pages (`reference/plotly-compat.md`,
`reference/colorscales.md`, `reference/marker-symbols.md`, `fundamentals/maps.md`). Both have a
`--check` mode that CI never runs: the docs build rewrites the files and passes, so the copy in
git can go stale. All four are up to date today. Run both checks in the `docs build` job before
the build.

**Done when** a schema change without its regenerated page fails CI.

### KEEP-3 — One place for the version, one release step

**P1 · M · agent** · Before REL-3

`release-state.ts` holds the published versions, but `0.1.0-alpha.0` is also typed by hand in
`installation.md`, `javascript.md`, `html.md`, `locales.md`, `charts/3d/index.md`, `roadmap.md`,
`performance.md`, `llms-index.md` and `stackblitz-example.ts`.

- Fill versions in from `release-state.ts`, or fail page lint when a pinned version differs from it.
  Leave measurements that name the version they were made with.
- Correct [releasing.md](docs/release/releasing.md): it never mentions `release-state.ts`, looks for
  "pre-alpha" notes that are gone, and describes writing `changelog.md` by hand, which
  `gen:changelog` now does.

**Done when** a release needs one docs edit, and a forgotten one fails a check.

### KEEP-4 — Tie "not supported" claims to the code

**P1 · M · agent** · After PROOF-1

The false claims in PROOF-1 and FRESH-1 all have one cause: a feature shipped and the pages saying it
was missing stayed. Keep one checked list of unsupported trace types and export formats, derived
from the trace registry and the export formats where possible. Build the lists in `why-holochart.md`,
`from-plotly.md`, `roadmap.md`, `llms-index.md` and `agent-skill.md` from it.

**Done when** registering one of the listed trace types fails a test until the list is updated.

### KEEP-5 — Two bugs in the quality report

**P1 · S · agent**

- **Anchors:** `anchorsOf` in `scripts/quality/links.ts` removes underscores before making the
  anchor, so `## register_renderer` becomes `registerrenderer` instead of `register-renderer`. The
  report's only "missing" anchor is this false alarm. Fix it, then make missing anchors an error.
- **Spelling:** `scripts/quality/spelling.ts` looks words up in a plain object, so "constructor"
  finds JavaScript's built-in property and is reported twice. Check own keys only.

**Done when** the report has no false findings and a link to a missing heading fails CI.

### KEEP-6 — Check external links on a schedule

**P1 · S · agent**

The quality report counts 130 external links to 65 hosts and fetches none. Add a weekly job
that does, retries, and reports only links that fail two runs in a row. Don't run it on pull
requests: other people's outages shouldn't block them.

**Done when** a dead link opens or updates one issue.

### KEEP-7 — An `AGENTS.md` for the docs, with a "docs to touch" list

**P1 · S · agent**

Every package has an `AGENTS.md`; `apps/docs` has only a 300-line README. Add a short one: which
command to run for which change, and which pages a change usually affects. For example, a new trace
type touches its chart page, the compatibility notes, the README and the agent skill. Add a line
about docs to the root "When you're done" list.

### KEEP-8 — Dates on pages that age

**P2 · S · agent**

Host versions, benchmarks and the comparison with other libraries carry dates in prose, in different
places. Add an optional `reviewed: YYYY-MM-DD` field for those pages, show it, and list pages older
than six months in the quality report. Report only; no failure.

### KEEP-9 — Cover more attributes in examples

**P2 · L · agent, in small batches**

Examples use 35.7% of attributes against a target of 70%, which is report only. backlog.md lists an
attribute target under "Not planned", so don't chase the number: add examples for gaps readers would
notice, such as error bars on histograms and hover label styling. Then lower the target or drop it.

---

## Routine

What keeps the site current once the stories above are done. Until its story lands, a row is a
manual check.

| When                | What                                                                | Who   | Automated by   |
| ------------------- | ------------------------------------------------------------------- | ----- | -------------- |
| Every pull request  | Update the pages the change affects; run `lint:pages` and `quality` | agent | KEEP-2, 5, 7   |
| Every deploy        | Check the live site                                                 | CI    | KEEP-1         |
| Every week          | External links                                                      | CI    | KEEP-6         |
| Every release       | Versions, install commands, CDN links, roadmap, "since" badges      | agent | KEEP-3         |
| Every minor release | The comparison table in `why-holochart.md`, which promises this     | agent | KEEP-8 reminds |
| Twice a year        | Dated demos, notebook host versions, pages past their review date   | agent | KEEP-8 reminds |
