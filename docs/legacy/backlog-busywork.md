> **Archived (2026-12-15): not the current plan.** Kept for history and for the story IDs that code and commits cite. Current work is in [backlog.md](../../backlog.md); see the [legacy index](README.md).

# Holochart busywork backlog: small jobs, large payoffs

Jobs that take an hour to two days and pay back as much as a feature: they unblock a release,
remove a failure an agent or contributor hits every day, or close a gap a user notices. Written
2026-12-07 against `a7ba92b` (`npm-release-preflight`, PR #57), from the open items of
`backlogv2.md` and `backlogv3.md`, the untriaged list in
[docs/planning/carried-over.md](carried-over.md), PR #57's CI run 47986669774, and
a sweep of the repository.

This file collects; it doesn't replace. Where an item comes from v2 or v3, that item stays the
source of truth: do the work there and tick it there. The [planning index](README.md)
says which document wins.

**Effort**: XS under an hour, S a few hours, M one or two days, for one agent or person.
**Payoff**: **L** unblocks the release or CI, is seen by most users, or saves time on every run;
**M** fixes something a real user or contributor hits, or removes a recurring cost.

## At a glance

| ID    | Item                                                         | Effort | Payoff | Source                 |
| ----- | ------------------------------------------------------------ | ------ | ------ | ---------------------- |
| BW-01 | Format the 31 files Prettier rejects                         | XS     | L      | PR #57 `lint`          |
| BW-02 | Land the 3D IIFE allowlist fix                               | XS     | L      | PR #57 bundle smoke    |
| BW-03 | Build the packages in the `three` matrix job                 | S      | L      | PR #57 `three`         |
| BW-04 | Stop the docs build running out of memory                    | S      | L      | PR #57 `build`         |
| BW-05 | Regenerate the gallery manifest                              | S      | L      | PR #57 `docs build`    |
| BW-06 | Add the missing visual baselines from CI                     | S      | L      | PR #57 `visual`        |
| BW-07 | Bring `animation.ts` and `objects.ts` back over 90% coverage | M      | L      | PR #57 `unit`          |
| BW-08 | Get the nine over-budget bundle entries back under budget    | M      | L      | PR #57 `bundle size`   |
| BW-09 | Fix the Python test that assumes plotly 6 encoding           | S      | M      | PR #57 Python workflow |
| BW-10 | Read and fix the `docs pages render` failure                 | S      | M      | PR #57                 |
| BW-11 | Turn on Vitest's persistent transform cache                  | XS     | L      | test runs              |
| BW-12 | Try `isolate: false` for the node-environment unit tests     | M      | M      | test runs              |
| BW-13 | Fix the two cold-import timeouts instead of listing them     | S      | M      | `tests/known-flaky.ts` |
| BW-14 | Silence jsdom's canvas `getContext` noise                    | S      | M      | test runs              |
| BW-15 | Replace the deprecated `inlineDynamicImports` option         | XS     | M      | test runs              |
| BW-16 | Upgrade API Extractor to a TypeScript 6 engine               | S      | M      | `pnpm api:check`       |
| BW-17 | Pin Actions by SHA; add CodeQL and dependency review         | S      | M      | V2-J2                  |
| BW-18 | Own shard for 3D hover specs; coverage floors for two more   | S      | M      | V2-J3                  |
| BW-19 | Make the declaration build reproducible                      | M      | M      | carried-over           |
| BW-20 | Check that a CSP-blocked text worker can't hang `newPlot`    | S      | L      | carried-over           |
| BW-21 | Fix leaks L1 and L2 on chart destroy                         | M      | L      | carried-over           |
| BW-22 | Range selector buttons reachable by Tab in Safari            | XS     | M      | carried-over           |
| BW-23 | Fix the two allowlisted colour-contrast findings             | S      | M      | carried-over           |
| BW-24 | Keyboard highlight where the pointer highlights              | M      | M      | carried-over, V2-F5    |
| BW-25 | `scattergl` and `scatterpolargl` aliases; one loss warning   | S      | L      | V2-E2                  |
| BW-26 | Remove stale deferral notes and the `holochart-dark` alias   | XS     | M      | V2-E10, V2-F6          |
| BW-27 | Shape legend entries; new and active selection styles        | S      | M      | V2-F4                  |
| BW-28 | Geo polish: cropped projections, graticule, hover, warnings  | S      | M      | carried-over           |
| BW-29 | Shared `coloraxis` for heatmap and contour                   | M      | M      | carried-over           |
| BW-30 | Copy chart to clipboard; download data as CSV                | M      | L      | V2-D5                  |
| BW-31 | `template: 'auto'` follows the system colour scheme          | M      | L      | V2-F6                  |
| BW-32 | Wide-form input in Express                                   | M      | L      | V2-E18                 |
| BW-33 | Modebar buttons for 3D scenes and maps                       | M      | M      | V2-F3                  |
| BW-34 | Summary as alt text in exported images                       | S      | M      | V3-Y3                  |
| BW-35 | Graph layout worker on by default                            | XS     | M      | carried-over           |
| BW-36 | Bring CONTRIBUTING's layout and coverage text up to date     | XS     | M      | repo sweep             |
| BW-37 | Fail the docs build on a stub page linked from navigation    | S      | M      | V2-I3                  |
| BW-38 | Privacy, governance and support pages                        | S      | M      | V2-J4                  |
| BW-39 | Docs deploy fails loudly; PR preview deploys                 | S      | M      | V2-I5                  |
| BW-40 | Dashboard docs: subplots or many charts, responsive sizing   | S      | M      | V3-S4                  |
| BW-41 | Lint rule: every public export has a TSDoc `@example`        | M      | M      | carried-over           |
| BW-42 | Python package hygiene: public Plotly API, `py.typed`, ruff  | S      | M      | V2-H6                  |
| BW-43 | Save or drop the `export-configure-text` work                | XS     | M      | repo sweep             |
| BW-44 | Triage the six `worktree-agent-*` branches                   | S      | M      | repo sweep             |
| BW-45 | Triage the 190 untriaged carried-over items                  | M      | M      | carried-over           |
| BW-46 | npm trusted publishing (OIDC); retire the token              | XS     | L      | V2-A4 (owner)          |

## Get PR #57 green

PR #57's last CI run (47986669774, at `a7ba92b`) failed in 15 jobs. Most of the causes are
mechanical. Nothing else in this file is worth starting before these, because every later change
is measured against this branch.

### BW-01 — Format the 31 files Prettier rejects · XS · L

`pnpm format:check` fails on 31 files (docs, demos, a few runtime and traces sources). Run
`pnpm format` on those paths and commit. Add `docs/perf/` to `.prettierignore` first: one of the
31 is a benchmark result, and measured output should stay byte-for-byte as written.
**Done when** the `lint` job passes.

**Status (2026-12-08):** Formatted all 30 source/doc files named in PR #57's lint log in
local commit `400df0d`. The 31st file is measured benchmark JSON and remains byte-for-byte
unchanged, protected by the new `docs/perf/` ignore rule. The original path check passes.
Added executable config-usage witnesses for four settings present in this checkout; that
lint gate and its five tests pass. The complete local lint sequence (`pnpm lint`,
`pnpm lint:config`, and `pnpm format:check`) passed. The same three commands passed in the
[hosted lint job](https://github.com/holochart/holochart/actions/runs/48011356806/job/147289807918)
on an isolated branch based on the original PR head. All three commands also passed on the
clean checkout of integration candidate `75f38457`. The PR branch was not changed.

### BW-02 — Land the 3D IIFE allowlist fix · XS · L

The "3D add-on bundles only 3D code" test predates the presentation effects moving into the 3D
add-on (`41a9908`); nothing is duplicated. The fix is in the `track-ar` worktree:
`tests/bundle/iife-3d.spec.ts` allows the two effects modules, `tests/bundle/iife.spec.ts` keeps
them out of the main script. **Done when** it is on the branch and `bundle smoke test` passes.

**Status (2026-12-08):** Ported both boundaries in local commit `9b4a18e`. The 3D test requires
the two effect modules in the add-on, and the 2D test requires them to be absent. The full
packaged browser suite passed on this checkout, most recently with 64 tests. On the clean
integration candidate `75f38457`, all 45 bundle tests passed with Node 22 in the same Playwright
1.65.1 image the CI job uses.

### BW-03 — Build the packages in the `three` matrix job · S · L

`three (min)` and `three (latest)` run the unit tests without building, so 29 tests fail: the
architecture tests read `packages/*/dist/` (ENOENT) and the worker tests fall back to the main
thread (`expected 'main' to be 'worker'`). Add the `build:packages` step the `unit` job has.
**Done when** both jobs pass.

**Status (2026-12-08, BW-46 prerequisite):** The matrix now builds the packages against the
selected version before its unit and browser tests. The minimum release uses `distanceRGBA`
for the point-light shader and has a JavaScript setter with a default argument. The tests now
use the shader that each version registers and parse the classic build as JavaScript.
Both legs passed the typecheck, package build, full unit run (9,377 passed, two skipped in each
leg) and 45 browser smoke tests locally on Node 22. The browser runs used the CI Playwright
image. No hosted rerun yet.

**Current candidate:** `1528909b` fixes two test-only type errors found by replaying the exact
Three.js workflow range on the updated release candidate. The PNG fixture now uses a typed PNG
instance and the selection fixture asserts the stored layout without indexing an untyped value.
Both Three.js 0.180.0 and 0.186.0 passed all 23 typecheck tasks, all 17 package builds, and the
full unit and Chromium bundle suites on Node 22. Each passed 9,433 unit tests with two skips
and all 56 browser tests. The catalog and lockfile were overridden only in the two scratch
matrix checkouts. Hosted PR checks still point to the older head.

### BW-04 — Stop the docs build running out of memory · S · L

`build (node 22)` and `build (node 26)` die in `apps/docs` with "JavaScript heap out of memory".
Raise the heap for that step (`NODE_OPTIONS=--max-old-space-size=…`) to unblock, then find what
made the build this large. **Done when** both `build` jobs pass and
the cause is noted in the workflow.

The failing Node 22 job reached about 8 GiB of live heap late in bundling. At that revision,
the docs package script hard-coded the 8 GiB limit, so a workflow environment override alone
could not change it.

**Status (2026-12-08, BW-46 prerequisite):** Raised the VitePress-only default to 12 GiB.
`HOLOCHART_DOCS_MAX_HEAP_MB` tunes that limit without discarding the caller's other Node
options, and the CI workflow records why it is needed. On the release candidate, the full
workspace build passed all 20 tasks on both Node 22 and Node 26. Both built the same 5,061 HTML
routes, including 889 gallery pages, 3,934 API pages, and 46 generated attribute pages.
The sampled live-heap peaks were 9,809 MiB on Node 22 and 8,385 MiB on Node 26. The hosted
matrix has not rerun.

### BW-05 — Regenerate the gallery manifest · S · L

`docs build` fails `gallery:check`. The job log lists 12 missing examples, including
`demos/track-d`, `geo/make-subplots` and `scene/presentation`, plus tag changes in `pie/depth-tilt`
and `view3d/transition`. Run `pnpm gallery`; thumbnails come from the CI container, like
baselines. **Done when** `pnpm gallery:check` passes.

**Status (2026-12-08, BW-46 prerequisite):** Rendered all 14 affected thumbnails with Node 22
in the CI Playwright image. This adds 12 entries and refreshes two. The 889-entry manifest
passes `pnpm gallery:check` with zero problems on both this branch and the release candidate.
Both use the same thumbnail bytes. Six documentation links follow the routes in each branch.
The full hosted docs build has not rerun.

The current worktree's gallery check also passes with 891 entries, including the newly
rendered Express wide-form thumbnail. Its existing pixel baseline passed unchanged.

### BW-06 — Add the missing visual baselines from CI · S · L

Examples have no baseline (beeswarm, decisiontree, the 2026 election demos and others), and some
were reported to differ. Download the run's `visual-diff-report` artifact and copy its `__actual__` PNGs into
`tests/visual/__baselines__/` after looking through them
([CONTRIBUTING.md § Visual regression tests](../../CONTRIBUTING.md#visual-regression-tests)). Look at the
diffs before accepting them. **Done when** both visual shards pass.

**Status (2026-12-08, BW-46 prerequisite):** GitHub run `47986669774` contains 100 distinct missing
baselines and one changed image, not 200 and four. Reviewed the screenshots and the existing
`scene/autorotate` diff. That example freezes its camera, and three local runs in the pinned
CI browser reproduced the hosted image byte for byte. Replayed both shards with the 101 reviewed
images. All 101 passed with unchanged tolerances. The initial shard 2 run timed out capturing
the unchanged `geo/holes` example. Both full shards subsequently passed on the Node 22
integration candidate `3ff38589` with three workers per shard and unchanged thresholds.
Shard 1 passed 457 tests (79 skipped), and shard 2 passed 510 (25 skipped), including
`geo/holes`. Commit `38c0af07` contains the reviewed images. The hosted shards have not rerun.

**Current candidate:** Both full visual shards passed on `1528909b` in the pinned Playwright
1.65.1 CI image without updating a baseline or changing a tolerance. Shard 1 passed 457
tests with 79 skips and shard 2 passed 511 tests with 25 skips. All 967 compared examples
met their thresholds. One additional passing test checks the registry against the filesystem.
The first offline rehearsal could not load a public font fallback, so the two final shards ran
with the same network access as the hosted job. The release PR still has the earlier check results.

### BW-07 — Bring `animation.ts` and `objects.ts` back over 90% coverage · M · L

The suite passes but the coverage gate fails: `packages/runtime/src/anim/animation.ts` is at 84.5%
lines, 80.5% functions and 83.5% branches, and `pipeline/objects.ts` at 85.2% branches, all
against 90%. `e3fcd5c` split `anim/state.ts` out of `animation.ts`, which may explain part of the
drop. Add tests
for the uncovered paths (`pnpm test:coverage` lists them); don't lower the thresholds.
**Done when** both `unit` jobs pass.

**Status (2026-12-08, BW-46 prerequisite):** Added tests for 2D/3D and 2.5D animation, rejected
frames, lazy object placement, 3D picking and offscreen export. The original CI coverage
report also showed misses in `objects-place.ts` and `export-source.ts`, so the new tests cover
those gate failures too. The full `pnpm test:coverage` run passed on Node 22 and Node 26 with
9,397 tests in each run and no lowered thresholds. Animation reached 91.12% branch coverage
(its other metrics are above 92%). Both object modules reached 100%, and the export source
reached 97.36% branches and 100% on the other metrics. The two named files also passed on the
working branch with the 1,240-test runtime suite. The hosted matrix has not rerun.

**Latest integration verification:** All coverage thresholds passed on the isolated Node 22
candidate. Animation reached 91.23% branch coverage, and both object modules and the export
source reached 100%. The final full run passed 9,695 tests and skipped two, with one existing
500 ms radial-layout timing check failing under load. That test passed on a single-worker rerun
without changing its assertion. The two default-look snapshots were refreshed only in the
verification copy, not in the shared checkout. Hosted CI still needs the reconciled candidate.

### BW-08 — Get the nine over-budget bundle entries back under budget · M · L

`pnpm size` fails nine entries. One stands out: the text engine (the lazy chunk of
core + scatter) is 305 kB against 49 kB, so something large now lands in it (font data or a second
copy of a dependency are the first things to look for). Fix that first: the rest are 0.4 to 5.9 kB over (core + scatter, basic,
core + geo, the 3D globe chunks, core + graph, core + decisiontree, core + graph3d, the 2D IIFE)
and may share its cause. Budgets change only by the maintainer's decision
(`tests/bundle/size/policy.ts`). **Done when** `bundle size` passes without a raised limit, or
each remaining raise has a measured cause and the maintainer's yes.

**Status (2026-12-08, BW-46 prerequisite):** The old text row was adding up every on-demand chunk
without its own bucket. A large PDF renderer was charged to text even though neither text drawing
nor SVG export imports it. The release preflight now measures the text engine under its unchanged
49 kB gate and the separately loaded PDF exporter under the existing working-branch 260 kB gate.
The remaining on-demand chunks still have a reported size. A browser test passed on both the
working branch and the release candidate, proving that PDF code loads only on PDF export.

The rebuilt Node 22 candidate measured 43,046 bytes for text, 253,148 for PDF and 11,860 for
the other on-demand chunks. A compression-only pass brought the classic 2D script to 707,892
bytes against its unchanged 712,500-byte cap. It keeps the original identifiers and emits a
composed source map. Seven existing failures remain in core + scatter, basic, geo, globe,
graph, decision tree and graph3d. A direct graph color-axis import passed 516 graph unit tests,
but the bundle analyzer found a chunk shared across the basic and graph lazy budgets. That
experiment is not in the release branch.

**Status (2026-12-08 follow-up):** The Node 22 integration candidate `3ff38589` passes
all 73 enforced size gates, with 16 additional measurements reported. No existing cap was
increased. Core + scatter is 162,045 bytes, basic 253,148, core + geo 208,322, the optional
3D globe 11,599, core + graph 220,710, decision tree 118,258 and graph3d 230,786. Classic 2D
is 708,806 bytes. Optional axis constraints, spikes, fill and append code stay out of ordinary
scatter charts. The visible table, globe effects and graph extras retain separate budgets.
The candidate scheduler fix also prevents a resumed lazy draw from losing the chart's
`ready` waiter to a follow-up layout pass. The size check is local until the source PR runs it.

**Latest local candidate:** Node 22 passes all 87 enforced gates, with 15 additional reported
measurements. Core + scatter is 163,475 of 163,750 bytes, basic is 256,423 of 257,000, and the
classic 2D script is 712,491 of 712,500. CSV, pie drawing, structured insights and modebar
feedback are measured separately where they load on demand. The classic export companion is
2,998 of 3,000 bytes. No existing cap was raised. Chromium verified that the classic CSV
path fetches the shared export companion once, and raster and vector export still pass.

**Integration checkpoint (2026-12-11).** The existing build artifacts on the integration branch
pass the core + graph and full ESM gates. The size gate still flags core + scatter (668 bytes
over), basic (579 bytes over) and the classic 3D add-on (147 bytes over). This measurement applies
to the integration branch. The separate release candidate's results are above.

**WebKit recovery candidate (2026-12-11).** A fresh build at `c4e9202c` has the same three
over-budget rows. Core + scatter is 700 bytes over (32 bytes larger than integration), basic is
599 bytes over (20 bytes larger), and the classic 3D add-on is still 147 bytes over. Full ESM
and the classic 2D script pass at 523.98 kB and 712.27 kB, respectively. Budgets are unchanged.

**Classic 3D follow-up (2026-12-11).** Applying the existing classic-script compression pass
to the 3D add-on brings the built script from 121,147 to 120,199 gzipped bytes, leaving 801 bytes
under its existing cap. The source map resolves to the TypeScript entry. The 2D and geo classic
scripts are byte-for-byte identical to the WebKit candidate's build. The full size check now flags
two entries: core + scatter (700 bytes over) and basic (599 bytes over). The pinned Chromium
bundle suite reports 80 passes, one skip and one Plotly alias comparison that passed on retry.
Both packaged 3D worker-loading cases passed. API reports match for all 34 packages.
Scoped `pnpm verify` passed.

### BW-09 — Fix the Python test that assumes plotly 6 encoding · S · M

The Python notebook bridge workflow fails only on `python (3.10, plotly>=5,<6)`:
`test_plotly_encoded_arrays_and_frames_are_preserved` (`packages/holochart-py/tests/test_widget.py:48`)
indexes `x["dtype"]`, but plotly 5 sends a plain list, not a typed-array dict. Branch the
expectation on the plotly version. **Done when** all three Python matrix entries pass.

**Status (2026-12-08, BW-46 prerequisite):** Reproduced the Plotly 5 failure locally, then
updated the test to check plain arrays on Plotly 5 and decoded bytes on Plotly 6 and 7. Both
paths still verify the full figure and frame. All three Python/Plotly matrix entries passed
locally with 36 tests and two optional-dependency skips each. Each installed wheel passed its
out-of-tree smoke check, and the wheel and sdist built from the packed npm `0.1.0-alpha.1`
tarball passed `twine check --strict`. The hosted matrix has not rerun.

The exact `0.1.0a1` wheel for candidate `1528909b` passed the installed bridge suite on
Python 3.10.22 with Plotly 5.24.1, Python 3.12.16 with Plotly 6.9.0, and Python 3.14.10
with Plotly 7.2.0. All three runs used the checked-in hash locks and imported from fresh
virtual environments outside the source checkout. Each passed 37 tests with two optional
skips and the installed-asset smoke check.

### BW-10 — Read and fix the `docs pages render` failure · S · M

`docs pages render` (`check:render`) failed after 19 minutes; its cause was not read for this
list. It may share BW-04's or BW-05's cause. **Done when** the job passes or its own item exists.

**Status (2026-12-08, BW-46 prerequisite):** The job's repeatable failure was the test expecting
786 gallery entries after the manifest grew to 877. The test now gets the expected inventory
from the published manifest and verified sources index. It still checks the language counts,
the announced result total and incremental card display. Reproduced the old failure, then
passed both local runs on the candidate. The two flaky cases are separate. Local traces show
dev-server reloads interrupting the layout-page probe and resetting the WebGL lifecycle
counters. The layout page, language facet, and WebGL lifecycle checks all passed against the
built site in the first rehearsal. A follow-up dev run also hit Chromium resource errors
while fetching source modules. CI now hands off the built site from `docs build` to
`docs pages render`, where the full suite runs against production preview without retries.
The production build and archive handoff passed locally. The unpacked site's 24,716 file paths
and SHA-256 checksums matched the build output. All three affected browser checks passed twice
without retries against that unpacked site, and Actionlint passed. The broader run identified
missing poster requests and Parquet checks that expired during worker initialization. Six
intentionally live-only embeds now omit poster requests, and the wide-form example has its
gallery thumbnail. Both Parquet aggregate checks passed after waiting explicitly for file
opening and aggregation, with their data assertions unchanged. The render check now restores
the scroll position when hydration moves an idle example out of view, which reproduced and
fixed the repository graph timeout. Local production preview uses the real edge handlers
for viewer assets and sharing stats. All 16 shared-viewer and theme checks and all three
edge-dependent page checks passed without retries. The first full run recorded 254 passes
and 29 failures before these fixes. The rebuilt 5,124-page site and its archive handoff
passed. The output omits all six missing poster URLs and serves the wide-form thumbnail.
All nine affected page checks passed, and the full Chromium run on the rebuilt site passed
all 283 tests in 13.2 minutes without retries. Hosted CI has not rerun on this source.

**17-package release candidate follow-up:** The isolated candidate still used VitePress dev mode
for `docs pages render`. Its job now downloads the `docs build` artifact and runs the production
browser checks without retries. The archive rehearsal reproduced 19,230 paths and digests and
included 5,064 HTML routes. Fixed the missing-poster requests on six live-only embeds and kept
the hydration scroll correction. The candidate's docs build quality gate exposed five missing
schema-container descriptions and 24 TypeScript snippet errors. Those checks now pass with
all 811 containers documented, all 459 previously checked snippets still checked, and no
new opt-outs. All 250 browser checks passed without retries on the restored production build.
After rebuilding with the quality fixes, the archive again matched all 19,230 files and 5,064
routes. The final Pages staging run passed 13 targeted checks, including the changed guides,
statistical traces, and gallery history. Hosted CI has not rerun on `6357ced6`.

## Faster, quieter test runs

Every agent run and every CI job pays these costs again.

### BW-11 — Turn on Vitest's persistent transform cache · XS · L

A full unit run spends 854 s of worker time (51% of the tracked time) transforming TypeScript that
did not change, and Vitest prints "persist transforms across runs with `fsModuleCache: true`".
Turn it on in `vitest.config.ts` and cache its folder in CI. **Done when** a second local run is
measurably faster and CI restores the cache.

**Status (2026-12-08):** Enabled the Vitest transform cache and configured the unit matrix to
restore it by operating system, architecture, Node version, lockfile and config (`3cb4858`). A fresh
14-file, 146-test run took 8.39 s; the same tests took 4.69 s in a second process using the
cache. Restore and save are separate CI steps, so a later coverage failure does not discard
usable transforms. The [cold run](https://github.com/holochart/holochart/actions/runs/48011356806)
saved both archives despite existing coverage failures. The
[warm run](https://github.com/holochart/holochart/actions/runs/48012497560) restored both the
Node 22 and Node 26 archives. That verifies the cache, not the coverage failures tracked elsewhere.

### BW-12 — Try `isolate: false` for the node-environment unit tests · M · M

Vitest estimates `isolate: false` would save about 76 s per run (701 workers spawned, about 330 ms
each). Tests that keep module state (registries, scales) may then leak into each other, so try it
on a Vitest project for the node-environment tests only and keep the jsdom ones isolated.
**Done when** the trial is measured, and kept only if the suite stays green over several seeds.

**Status (2026-12-08):** Measured a two-project trial on Node 26 with six workers and shuffled
file order. All 131 jsdom specs stayed isolated. At seed 31, the isolated control passed 9,645
tests (2 skipped) in 178 seconds. Reusing workers for the 612 Node specs took 110 seconds,
but six tests in `geo/location-data.test.ts` failed. The basemap mocks did not receive calls
they received in the isolated run. Seeds 71 and 107 also failed with shared workers, in different
specs (2 failures in 112 seconds and 4 in 151 seconds respectively). Kept per-file isolation and
left the Vitest config unchanged.

### BW-13 — Fix the two cold-import timeouts instead of listing them · S · M

`packages/holochart/src/geo.test.ts` and `graph.test.ts` import the whole bundle from source and
pass 30 s under a full parallel run. They are in `tests/known-flaky.ts` for now. Give them a
longer timeout of their own, or import once in a `beforeAll` with its own limit, then remove both
entries. **Done when** the known-flaky list is empty of them and 10 full runs pass.

**Status (2026-12-08):** Both suites now import once in a bounded setup hook and capture the
main-only registry before loading the add-on. No global timeout changed. All six tests passed
with the transform cache off and the order shuffled. Ten full-suite runs passed across Node 22
and 26. An additional attempt saw an old chord-navigation assertion while the chord source and
test were being updated. The chord suite and the full rerun passed once the pair was aligned.
The flaky registry is absent on `npm-release-preflight`. A companion patch that clears both
entries was verified against `track-ar` (`db0ab1ee`), but that separate branch was not changed.

**Release-candidate port:** On `267a53f2`, the two suites passed all six tests on four cold
shuffles, and the full cold suite in CI's normal order passed 9,408 tests with two skipped.
An additional global shuffle reproduced order-sensitive failures in 16 unchanged suites,
not in the two cold-import suites. The two-file patch also applies with the BW-17 port.

### BW-14 — Silence jsdom's canvas `getContext` noise · S · M

Every run prints "Not implemented: HTMLCanvasElement's getContext()" from jsdom, which buries real
warnings an agent should read. Stub `getContext` to return `null` in a jsdom setup file (the tests
already pass without a context, so only the message goes). **Done when** a full run prints none.

**Status (2026-12-08):** The Vitest setup now supplies a quiet null canvas context only in
jsdom. Browser contexts and existing per-test mocks are unchanged. The Node 26 coverage run on
the release candidate with the setup applied passed 9,400 tests (two skipped), with no
`HTMLCanvasElement.getContext` implementation warnings.

### BW-15 — Replace the deprecated `inlineDynamicImports` option · XS · M

`tools/gallery-gen/src/standalone.ts:60` uses `inlineDynamicImports`, which Rolldown now warns is
deprecated in favour of `codeSplitting: false`; the warning shows in unit runs. **Done when** the
warning is gone and the standalone export still produces one file.

**Status (2026-12-08):** Replaced the deprecated Rolldown option with `codeSplitting: false`.
The exporter now rejects anything other than one JavaScript chunk. All three standalone
export tests passed without the warning on this branch. Implementation commit `368d1f43`.

### BW-16 — Upgrade API Extractor to a TypeScript 6 engine · S · M

`pnpm api:check` notes that the repository's TypeScript 6.0.3 is newer than API Extractor's bundled
compiler, so a report can miss or misread new syntax. Upgrade `@microsoft/api-extractor`, then
`pnpm api:report`. **Done when** the note is gone and any report diff is explained.

**Status (2026-12-08):** API Extractor 7.60.2 bundles TypeScript 6.0.3, the same version as
the workspace. The frozen install passed. The API report regeneration and check produced no
diff and no version warning on the release candidate (26 packages). The check also passed in
the current working checkout (31 packages).

### BW-17 — Pin Actions by SHA; add CodeQL and dependency review · S · M

V2-J2, still open. The workflows reference external actions 29 times, all by tag (`actions/checkout@v7`).
Pin them by commit SHA (Dependabot updates pinned SHAs), and add CodeQL and
`actions/dependency-review-action` on PRs. **Done when** V2-J2's first two bullets are ticked.

**Status (2026-12-08):** All 64 external Action invocations and the browser-test container are
pinned. Only the two release jobs that write to GitHub retain checkout credentials. CodeQL,
dependency review, and Scorecard workflows are in place. The official CycloneDX schema validated
the release SBOM for the 18 exact alpha archives and 129 dependencies. Hash-locked Python CI
and PyPI build installs resolved the remaining five local Scorecard findings. All three focused
workflow checks now score 10/10, and pip rejected a deliberately incorrect hash. The locked
Python 3.10, 3.12 and 3.14 lanes built and smoke-tested their wheels. The saved PNG and nbconvert
tests, two fresh-kernel notebooks, and the JupyterLite Chromium check passed. An exact alpha npm
archive also built a PyPI wheel that passed strict Twine and the installed smoke check. The
hosted scan and dependency-graph availability remain unverified. Nothing was pushed or released.

**Release-candidate port:** BW-17 also applies cleanly to the tested 17-package candidate
`267a53f2`. The port pins all 64 external Actions and all ten container uses, preserving
the candidate's Playwright 1.65.1 and setup-python v7. All 18 distinct Action references
resolved to their upstream definitions. Workflow lint passed, and local Scorecard checks
for workflow safety, dependency pinning, and token permissions scored 10/10 each. The
CycloneDX SBOM describes the 17 exact archives and 54 total components, validates against
the 1.5 schema, and refuses to build from a tarball that fails the plan's SHA-256 check.
Python 3.10, 3.12, and 3.14 each passed 36 bridge tests and the installed smoke, with two
tests skipped per lane. The locked release build passed strict Twine and a fresh install,
and two notebooks passed fresh-kernel checks with the pinned notebook environment.
The `bw17-for-267a53f2.patch` handoff reapplies byte for byte. Neither GitHub PR changed.

### BW-18 — Own shard for 3D hover specs; coverage floors for two more · S · M

V2-J3, still open: give the 3D hover specs their own interaction shard (they are the slowest and
the most timing-sensitive), and add coverage thresholds for `components` and `express` at their
measured level. **Done when** V2-J3 is ticked.

**Status (2026-12-08):** Added package-level coverage floors and a CI job summary. The 638
interaction tests partitioned without overlap into 300, 300 and 38, with all 38 dedicated 3D
hover tests passing on one Chromium worker. Node 26 passed all 9,621 workspace tests and the new
coverage floors. Actionlint passed. V2-J3's two bullets are checked, but package-wide floor
coverage beyond the named packages remains part of the broader acceptance.

**Follow-up (2026-12-13):** Added floors for all 19 TypeScript packages and a 60% branch and
statement coverage gate for the installed Python wheel. All three Python CI lanes passed the new
floor locally. The enforcing runs met all TypeScript coverage floors on Node 22 and 26. Node 22
passed 9,880 tests. Node 26's full run hit the Core JSON Patch property timeout. Both Node 26
timeout seeds passed in isolation.

**17-package candidate:** Playwright discovered 637 cases across the two regular shards
and the dedicated 3D shard. All 38 dedicated tests passed without retries. The first regular
run found a timing assumption in the large-graph fixture: two animation frames could elapse
before the runtime replaced the idle plot's calc data (the trace reached the 10,000-node
pending state on the next sampled frame). Candidate `01685f1` waits for an actual pending
draw, still fails if the layout settles first, and retains the draw count, responsiveness and
exact main-thread position checks. The change is test-only; the release tarballs are unchanged.
The corrected 10,000-node test and the unchanged worker byte-parity test each passed twice
with no retries. The original shard 1 run had 297 first-pass results, one fixture failure,
one Chromium context setup timeout that passed on retry, and one intentional skip. A complete
shard 1 rerun has started on the corrected commit. Shard 2 passed 298 cases with no retries
and one intentional skip, including the chart-leak coverage at ten cycles per case.

### BW-19 — Make the declaration build reproducible · M · M

Clean builds emit inferred unions in different orders in 4 or 5 packages (carried-over,
`backlog.md` L468; ADR-015), which can make an API report differ with no code change. Find the
types and annotate them explicitly. **Done when** two clean builds give byte-identical `.d.ts`.

**Status (2026-12-08):** Reproduced five differing declaration files before the fix, all due to
reordered inferred unions in enum and flag-list schemas. Annotated both builders with named types
that carry the ordered choices as tuples and preserve the same accepted input and full value types.
With the fix, two clean Node 22 builds of all 18 packages emitted the same 46 declaration files
byte for byte. The focused attribute suite passed all eight tests.

## Bugs users hit

### BW-20 — Check that a CSP-blocked text worker can't hang `newPlot` · S · L

Carried over (`backlog.md` L386): when a policy without `blob:` blocks the text worker or the
built-in font, the chart drew without text and `newPlot` and `react` never settled. A promise that
never settles hangs the host app. Reproduce under the CSP test page. If it still happens, reject
or resolve with a warning. **Done when** a test under a strict CSP shows `newPlot` settling.

**Status (2026-12-08):** Added a packed script-tag regression under separate worker-blocking
and font-blocking CSP headers. It observes real browser policy violations, waits for both
`newPlot` and `react`, verifies the updated chart, and checks that the existing timeout emits
one warning. All six checks passed across Chromium, Firefox and Playwright WebKit. No runtime
change was needed. The CSP guide and the original checklist now describe the bounded wait.

### BW-21 — Fix leaks L1 and L2 on chart destroy · M · L

Carried over (`backlog.md` L315, L318). L1: each destroyed chart with its own context stays
reachable (about 25 kB) through a `dispose` listener. L2: on the shared renderer, 1 to 4 GL buffers
stay behind per destroyed chart in 15 of 22 families, from troika's text batches. Dashboards that
remount charts grow without bound. `tests/interaction/leak.spec.ts` measures both.
**Done when** the leak spec's allowances for L1 and L2 are removed and it passes.

**Status (2026-12-08):** Already fixed by V2-C8. The texture-ownership fix detaches only the
retiring renderer's listeners. The text-batch fix disposes GPU geometry before replacing its
attributes. The leak spec's allowance list is empty, and all 49 local Chromium cases have
passing results across the [original run and focused rechecks](../perf/c8-texture-leaks-2026-10-12.json).
A fresh 10-round Chromium sweep passed 44 cases on the first run. The other five were
interrupted by Vite navigation or a dynamic import during setup and all passed on focused
rechecks without changing the leak assertions. This is local acceptance, not a pass of the
hosted 100-round browser matrix.

### BW-22 — Range selector buttons reachable by Tab in Safari · XS · M

Carried over (`backlog.md` L314): WebKit skips `<button>` elements on Tab unless they have a
`tabindex`, so keyboard users there can't reach the range selector
(`packages/components/src/rangeselector/rangeselector.ts:268`). **Done when** the buttons get
`tabIndex = 0` and the WebKit interaction run reaches them.

**Status (2026-12-08):** Set `tabIndex = 0`, removed the WebKit-specific skip, and passed the
full focus-order assertion in the Playwright WebKit Linux container, including Shift+Tab.
Re-ran that assertion with a fresh sandbox server. Closed the original `backlog.md` checkbox
and updated the browser support record in commit `3fda9b67`.

### BW-23 — Fix the two allowlisted colour-contrast findings · S · M

Carried over (`backlog.md` L509): axe's `color-contrast` rule is allowlisted for the pressed range
selector button (4.39:1, from the built-in template) and for white hover-label text on the trace
colour (4.08:1 on `#636efa`, Plotly's rule); `AXE_STRICT=1` shows both. Fix the template colour,
and pick the hover-label text colour by contrast. **Done when** both allowlist entries are gone.

**Status (2026-12-08):** The pressed button now measures 4.75:1 and the default text on Plotly
blue measures 5.14:1. The axe audit no longer has an allowlist. All 35 Chromium audits passed
across the run and a retry of two cold-load navigation failures. Five visual checks and the
bundle-size gate also passed without updating screenshots or budgets.

### BW-24 — Keyboard highlight where the pointer highlights · M · M

Carried over (`backlog.md` L507, L1087, L1145) and part of V2-F5: treemap and icicle tiles, sankey
links and graph nodes highlight under the pointer but not under the keyboard cursor or
`chart.hover()`, and a chord node that is only a target has no ↓ key. Route the keyboard cursor
through the same highlight path. **Done when** an interaction spec covers each family.

**Status (2026-12-08):** The resolved keyboard and `chart.hover()` point now reaches the same
view highlight as the pointer. Interactive Chromium checks compare the actual outline and color
buffers for treemap, icicle, Sankey links and graph nodes. They also verify that Escape and
`chart.unhover()` clear the highlight, and that Down enters the first incoming ribbon of a
target-only chord node. The five new browser checks and 703 focused unit tests passed.
The existing tree-fold keyboard case also passes. The integrated Node 22 snapshot passes all
83 bundle gates without a raised limit. It measures 711,443 bytes for classic 2D and 112,839
bytes for the decision-tree entry. The latter loads the cards before `chart.ready` settles,
keeps the painter on demand for export, and has a separate 28 kB gate for the remaining lazy
chunks (26,346 bytes measured). The image-export baseline passed unchanged.
A controlled Chromium comparison produced byte-identical `decisiontree/light` PNGs with the eager
and lazy renderers. That example's existing baseline difference is independent of the split.

### BW-25 — `scattergl` and `scatterpolargl` aliases; one loss warning · S · L

V2-E2 (P0, still open). A Plotly figure with `type: 'scattergl'`, the usual choice for large
data, doesn't render: neither type is registered. Register both as aliases of the GPU-drawn
`scatter` and `scatterpolar`, and warn once per figure listing every dropped trace type and
attribute. **Done when** V2-E2 is ticked; the plotly.py bridge benefits at once.

**Status (2026-12-08):** The render and validation registries resolve both Plotly aliases to
the existing scatter modules. The classic Chromium test rendered the 100,000-point Plotly GL
example shape and a polar trace from unchanged JSON, then matched the PNG rendered with canonical
names. The default logger groups hidden trace types and ignored attributes, while validation and
the Node converter still return individual issues. All 82 focused tests and 80 bundle budgets
passed. The migration guide, compatibility table and changeset are updated. Not published.

**Release-candidate port:** The older `de78649c` tree did not register either alias. The
port resolves both to the original modules and preserves the trace names from the input.
The default warning lists hidden traces and ignored attributes together, suppresses repeats
for the same unchanged figure, and leaves per-issue callbacks and strict mode intact.
The 100,000-point comparison and warning test passed in Chromium, Firefox, and WebKit.
Real Plotly 5 and 7 figures also rendered and exported in Chromium, exercising plain
arrays and binary columns. Full Node 26 coverage passed with 9,415 tests and two skips.
All 73 size budgets and 26 API reports passed. The gzipped
classic bundle is 709.12 kB against 712.5 kB, and the 3D add-on is byte-for-byte unchanged.
The generated compatibility table reports both aliases and the docs linter passed. The
`bw25-for-de78649c.patch` handoff reapplies cleanly. Neither PR changed.

### BW-26 — Remove stale deferral notes and the `holochart-dark` alias · XS · M

V2-E10: deferral notes for attributes that now work (`bar` `marker.colorbar`, pie `uniformtext`)
still tell users they don't. V2-F6: the deprecated `holochart-dark` template alias
(`packages/themes/src/index.ts:67`, ADR-021) can go, as a `minor` with a changeset.
**Done when** both bullets are ticked.

**Status (2026-12-08):** Removed both stale deferrals, the `holochart-dark` registry key and
the deprecated `holochartDark` export. Updated the public theme report and migration guidance,
added a minor changeset, and checked both original v2 bullets. The theme, contrast and pie
tests passed, as did the seven shared colorbar tests, including the bar hook. Rechecked the
canonical-theme behavior on the current worktree and committed the isolated fix as `d4323f1d`.

### BW-27 — Shape legend entries; new and active selection styles · S · M

V2-F4 (P1, S): draw legend entries for shapes with `showlegend`, and add the `newselection` and
`activeselection` style containers. Both are common in ported Plotly dashboards.
**Done when** V2-F4 is ticked, with a visual example.

**Status (2026-12-08):** Shapes now have keyboard- and pointer-operable legend entries, including
shared groups with traces. Dragging previews the configured outline, and activating a selection
uses the configured fill and opacity. The [gallery example](../../examples/legends/shape-selections.ts)
demonstrates both. Packaged Chromium tests cover the interaction and verify offline notebook
rendering. The gallery visual passed, both the npm tarball and Python wheel include the offline
companion, and all 56 installed Python tests passed. All 83 bundle budgets passed without raising
an existing cap. The classic 2D bundle is 711.44 kB gzipped against 712.5 kB.

**Release-candidate port:** `3e2b9a21` adds the legend and selection changes to the separate
17-package candidate. Chromium, Firefox and WebKit passed the pointer, keyboard and offline
notebook tests. The gallery visual and manifest check passed. All 75 size checks passed without
raising a cap. The classic script is 708.91 kB gzipped against 712.5 kB, down from 709.66 kB on
the previous candidate. Its 3.11 kB selection companion loads only when needed. On the versioned
build, the exact npm scripts match the files tested in the browser, and the Python wheel contains
the byte-identical offline widget. The full coverage run passed 9,433 tests with two skips, and
the 16 targeted browser interaction tests passed without retries. The 17-package candidate has
not been pushed or approved.

### BW-28 — Geo polish: cropped projections, graticule, hover, warnings · S · M

Carried over (`backlog.md` L746, L807, L878, L879): six projections (`albers`, `bonne`,
`collignon`, `conic equal area`, `conic equidistant`, `hill`) crop the top of their default view; a dashed graticule's
dashes slide while the globe turns; an extruded region's hover doesn't show its elevation; a
failed basemap warns twice. Each is a few lines. **Done when** each has a test or baseline.

**Status (2026-12-08):** The six default world projections fit their full outlines, globe
graticule dashes stay anchored as the globe turns, hover reports a raised region's elevation,
and the same failed basemap load warns only once. All four fixes have regression tests. The
projection contact sheet passed its visual check against the updated baseline. The separate
tilted `satellite` item remains open.

**Release-candidate port:** Candidate `561249fe` carries all four changes. Testing exposed a
centering regression in the original outline fix, so the release candidate and working tree
now keep the fitted offset only for the default center. An explicit center stays at the
midpoint, and a serialized pan and zoom redraw the same view. The focused release suites
passed 944 tests, the full coverage run passed with 9,429 tests and two skips, and all 72
geo browser interactions passed. The release contact sheet matched its existing baseline.
The working tree passed both focused suites but its visual run timed out while the sandbox
reported a missing `@mk7s/hologpu` dependency from the pixel-globe demo. The 74 size
budgets passed without raising any cap. The 3D add-on is 120.86 kB gzipped against 121 kB,
and the classic script remains 709.66 kB against 712.5 kB. The only API report change is
the optional `Line3DOptions.dashSpace` setting. The `verified-pr57-geo-review.bundle` imports
as a fast-forward of the unchanged PR #57.

### BW-29 — Shared `coloraxis` for heatmap and contour · M · M

Carried over (`backlog.md` L783): `coloraxis` works for marker-coloured traces only, so a heatmap
beside a scatter can't share a colour scale, which Plotly users expect. **Done when** heatmap and
contour read a shared `coloraxis` and one colorbar serves both.

**Status (2026-12-08):** Grid calcs and marker colors now contribute to the same axis extent.
Contours color their levels in that domain and use the shared continuous colorbar instead of
replacing it with a trace-specific banded bar. Six cross-package tests cover all three traces
going first, manual limits, a hidden bar, band colors and a layout redraw without recalc. Five
failed before the fix. The related grid and histogram test run passed all 190 tests.

**Visual follow-up (2026-12-11).** The contour smoothing example now shows the shared continuous
colorbar, and its bands use the shared axis domain. The integration and WebKit recovery candidate
produced the same PNG. Regenerated only `contour/smoothing` in the pinned Playwright image.
The fresh baseline passed in the same image, and all six shared-coloraxis unit tests passed.

## Cheap features with a wide reach

### BW-30 — Copy chart to clipboard; download data as CSV · M · L

Half of V2-D5: modebar buttons to copy the chart as an image and download the plotted data as
CSV. Pasting into slides is the first thing V4's slide track (V4-S1) needs, and both are common
requests from Plotly users. **Done when** both buttons work in Chromium, Firefox and WebKit.

**Status (2026-12-08):** `copyImage` and `downloadCsv` are opt-in modebar buttons. The clipboard
write starts from the click and waits for the PNG. CSV uses the visible traces' full data tables,
even when accessibility tables are off. Both buttons passed in Chromium, Firefox and WebKit.
The Chromium test verified the clipboard's PNG MIME type and 640×400 dimensions with clipboard
permissions enabled. All three browsers produced the complete 123-row CSV and excluded the
legend-only trace.

### BW-31 — `template: 'auto'` follows the system colour scheme · M · L

One bullet of V2-F6: a light and dark template pair chosen by `prefers-color-scheme`, switching
live. Docs sites and dashboards need it, and V4-T1 builds on it. **Done when** the bullet is
ticked, with an interaction test that flips the scheme.

**Status (2026-12-08):** `layout.template: 'auto'` follows the chart document's system
preference. Chromium verified light → dark → light without a `relayout` call, with explicit
layout overrides and axis ranges intact. Choosing an explicit template stops the updates.

**Host CSS (2026-12-13).** V2-F6 adds live CSS custom properties to templates. Tests in the
packaged ESM and classic builds check inherited tokens, colour-scheme changes, preserved axis
ranges and the resolved background in a PNG export. The Chromium interaction test still
passes the original `'auto'` scenario. See [V2-F6 in the engineering backlog](backlogv2.md).

### BW-32 — Wide-form input in Express · M · L

V2-E18: Plotly Express accepts wide data (`y=['a', 'b', 'c']`) in its cartesian builders, and a
lot of real code uses it. Holochart's Express requires long form. **Done when** the cartesian
builders accept wide form and `examples/express/` has one example.

**Status (2026-12-08):** Eleven Express builders accept named series on either axis.
Inline arrays still work, and the melted rows preserve facets and custom data. The 243-test
Express suite passed, and the wide-form medal bar example has a Chromium visual baseline.

### BW-33 — Modebar buttons for 3D scenes and maps · M · M

V2-F3, and carried over (`backlog.md` L833): scenes and geo subplots have no modebar buttons of
their own (turntable/orbit, reset camera, zoom on maps). Register them from the package that owns
the subplot. **Done when** the bullet is ticked and the interaction suite clicks each one.

**Status (2026-12-08):** The geo package registers zoom in, zoom out and reset. Chromium
clicked all three on a chart with two geo subplots and all six scene controls, including both
camera resets.

**Tile maps (2026-12-13).** V2-F3 added the corresponding tile-map buttons and their legacy
Mapbox names. Chromium, Firefox and WebKit verified zoom and reset on a chart with two tile maps.
See V2-F3 in the [engineering backlog](backlogv2.md).

### BW-34 — Summary as alt text in exported images · S · M

V3-Y3: exported PNG, JPEG and WebP carry `describe()`'s summary in their metadata, so an image
pasted into a document keeps its description. **Done when** the bullet is ticked and a test reads
the metadata back.

**Status (2026-12-08):** PNG, JPEG and WebP embed IPTC XMP alt text and a caption without
re-encoding pixels. SVG exports include `<title>` and `<desc>`. Tests read the metadata back
from decoded exports and verify PNG from the offline notebook bundle and Node API. All 14
focused browser tests and 81 size checks passed. The classic 2D entry is 712.01 of 712.5 kB;
the 2.10 kB raster companion loads only on export. Whether pasted images keep the metadata
depends on the receiving application. The separate Python widget `describe()` bullet is unchanged.

**Release-candidate port:** Candidate `22c292eb` includes BW-25 and this export metadata port.
Browser tests read the XMP fields back from PNG, JPEG, and WebP and confirmed identical decoded
pixels after stripping the metadata. Node export and the offline notebook also retained the
description, and the notebook test's widget was byte-identical to the wheel built from the
locally packed npm chart. The full Chromium bundle suite passed all 55 tests, the focused Firefox
and WebKit suites passed, and Node 26 coverage passed with 9,418 tests and two skips. All 74
size budgets and 26 API reports passed. The classic bundle is 709.66 kB gzipped against the
unchanged 712.5 kB cap. The 1.34 kB metadata companion is fetched only on first raster export
and embedded in the offline widget. The patch layers on BW-25 and the
`verified-pr57-aliases-and-raster.bundle` imported as a fast-forward of the unmodified PR #57.
No package was published.

### BW-35 — Graph layout worker on by default · XS · M

Carried over (`backlog.md` L1126): the graph trace's `worker` follows `config.worker` and is off by
default. Making it `'auto'` is one line, waiting on ADR-011 and a trial of the worker file in the
bundler fixtures. **Done when** ADR-011 decides it, then the line changes.

**Status (2026-12-08):** ADR-011 now decides `auto` for 2D graph layout only. Small graphs
stay synchronous and explicit trace or chart settings still win. The packed webpack test
received a real worker result for a 1,000-node default graph, but not for a small graph or
an explicitly opted-out graph. The Parcel and Rollup trials ran the packaged standalone
worker under same-origin CSP in Chromium, Firefox and Playwright WebKit. The 76 targeted unit
tests passed. The graph and core defaults tests passed again on this worktree. Native Safari
was not tested. Implementation commit `bc081d1`.

The full-suite regression test for the main-thread simulation limit now explicitly selects
`worker: false`. It no longer depends on the default that this story changed. All 48 graph
arrangement checks pass.

## Docs and contributor experience

### BW-36 — Bring CONTRIBUTING's layout and coverage text up to date · XS · M

The repository layout block in `CONTRIBUTING.md` lists 8 of the 18 packages (no `traces-*` but
basic, no `export`, `locales` or `holochart-py`), and the unit test section says the trace-calc
coverage threshold "is still planned" though `vitest.config.ts` enforces it. Link to the package
map in `AGENTS.md` rather than keeping a second list. **Done when** both are fixed.

**Status (2026-12-08):** Replaced the partial layout list with a link to the `AGENTS.md`
package map, including export, locales, all trace families, Python and MCP. The map covers
every package directory. The contribution guide now records the enforced 85% calc grouping
per trace package and all four coverage metrics.

### BW-37 — Fail the docs build on a stub page linked from navigation · S · M

V2-I3's gate: `lint:pages` counts 4 stub and 5 draft pages; nothing stops a stub from being linked
in the sidebar. **Done when** the docs build fails on a stub reachable from navigation.

**Status (2026-12-08):** The page linter and VitePress production build now reject stubs linked
from the header or sidebar. A real VitePress fixture failed on a linked stub, then built after
the page became a draft. The docs typecheck and live navigation lint passed. Removed unfinished
component-plugin and playground entries from the committed navigation. The in-progress V4
playground remains linked in the worktree because it is no longer a stub there. The customization
landing page now explains the supported options. The V2-I3 gate is checked, but the broader
story still owns finishing the remaining drafts.

### BW-38 — Privacy, governance and support pages · S · M

V2-J4: a privacy page (no telemetry; every network request the library can make and how to turn
each off), plus GOVERNANCE and SUPPORT pages with a release cadence. Companies check for these
before adopting. **Done when** V2-J4 is ticked.

**Status (2026-12-08):** Added the README-linked Privacy, Governance, and Support pages, including
the six-month previous-major support window from 1.0. The URL allowlist now also covers custom
GeoJSON in traces, frames, and templates. The packaged Chromium test blocks third-party traffic
and verifies that a chart with text, a bundled 1:50m map, and PNG export uses only same-origin
assets. The 54 focused tests and tooling typecheck passed.

**Follow-up (2026-12-13):** The privacy page now lists tile-map assets, 3D textures, custom-element
figure files and live MCP App fonts. The default tile map and an untrusted tile style both drew
and exported in Chromium, Firefox and WebKit without attempting tile or third-party requests.
The README link and the privacy page's local links resolved. See V2-J4.

**Release-candidate comparison:** The older `267a53f2` candidate ships maps through ESM
and has neither the figure origin allowlist nor the classic map add-on. Its separate
privacy, governance, and support patch documents the existing browser-policy option
without promising the newer features. A test built from that candidate's packaged ESM
rendered and exported a bundled 1:50m map without third-party requests, and the page CSP
blocked a figure-supplied cross-origin GeoJSON URL. Both checks passed in Chromium,
Firefox, and WebKit. All local links in the three pages resolved. The candidate patches
reapply independently and together with BW-17. Nothing was deployed.

### BW-39 — Docs deploy fails loudly; PR preview deploys · S · M

V2-I5: `docs.yml` skips the deploy without an error when the secrets are missing, and PRs have no
preview. **Done when** the first bullet of V2-I5 is ticked.

**Status (2026-12-08):** The workflow fails before building when either Cloudflare credential is
missing and routes same-repository PRs to separate `pr-<number>` preview branches. It does not
request a credentialed job for forks or Dependabot. Actionlint passed and the credential guard
was tested with and without both inputs. All six staging tests passed on the current checkout.
The rebuilt site staged 18,682 files for a PR preview. Local Pages verified `noindex`, viewer
asset CORS, the disabled upload route, and the lean-page rewrites. Browser tests for gallery
history navigation and isolated viewer downloads both passed twice against the staged site.
Nothing was uploaded. The live workflow remains unverified because the repository has no
`docs-preview` environment.

The isolated 17-package candidate staged 19,231 files under the Pages limits. Local Wrangler
returned the root redirect and `noindex`, rendered the BW-27 shape-legend example, verified
keyboard toggling and the complete source download, and passed the gallery browser-history
check. This candidate does not contain the newer sharing viewer, and no files were uploaded.

### BW-40 — Dashboard docs: subplots or many charts, responsive sizing · S · M

V3-S4's two docs bullets: when to use subplots in one chart versus many charts (the shared
renderer changes the answer), and responsive sizing for dashboards. **Done when** both bullets
are ticked.

**Status (2026-12-08):** The dashboard guide compares linked subplots with independent cards
and includes a complete responsive grid example. A Chromium check mounted two real charts,
shrunk their container from 900 to 320 px without resizing the window, and verified that the
cards stacked and the chart widths followed. Both V3-S4 docs bullets are checked.

### BW-41 — Lint rule: every public export has a TSDoc `@example` · M · M

Carried over (`plan.md` L1745): the rule was never written. The generated API reference and agents
reading `.d.ts` files both depend on it. Start as a warning with a ratchet on the count.
**Done when** the rule runs in `pnpm lint` and the count can only go down.

**Status (2026-12-08):** `pnpm lint` checks nonempty `@example` tags at public declarations,
following aliases and namespace re-exports across published entrypoints. Existing omissions
are warnings. New omissions, stale baseline entries and CI baseline additions fail the check.

### BW-42 — Python package hygiene: public Plotly API, `py.typed`, ruff · S · M

V2-H6: `renderer.py` imports the private `plotly.io._base_renderers`, which breaks without notice
on a plotly release, and the package ships no `py.typed` and runs no ruff or mypy.
**Done when** V2-H6 is ticked.

**Status (2026-12-08):** The package uses Plotly's public renderer imports, ships `py.typed`,
and checks all 14 source files with Ruff and strict mypy at the Python 3.10 language target.
CI also type-checks a consumer against the installed wheel outside the repository. The local
wheel was built from the sdist and passed both installed checks. Python 3.14 passed all 56
tests, including the saved notebook and nbconvert test and the optional app adapters. Python
3.10 with Plotly 5 passed the installed smoke and 24 bridge tests, with 3 optional tests skipped.
Not published.

**Release-candidate port:** The older 17-package tree already imported the public Plotly renderer,
but strict mypy reported 88 errors across nine modules and the wheel lacked the PEP 561 marker.
The port adds checked annotations and `py.typed` without importing the newer widget features.
Ruff and strict mypy passed on all 11 checked files, and the installed wheel's type check both
accepted valid usage and rejected a non-figure and a non-mapping update. Python 3.10, 3.12 and
3.14 each passed 37 tests, with two optional skips per lane. A lane with the optional dependencies
passed all 39 tests and checked the installed Dash and Panel adapters. The wheel built from the
exact npm archive and its sdist preserved the marker and version stub and passed strict Twine.
The port is in `de78649c` alongside BW-13, BW-17, and BW-38 in the
`verified-pr57-small-story-review.bundle` handoff. A clean import verified a fast-forward from
PR #57. The set of 17 publishable npm packages is unchanged, and nothing was pushed.

**Exact-wheel host check:** `0.1.0a1` passed Ruff, strict mypy and installed-wheel types on
candidate `1528909b`. Fresh kernels executed all 14 learning notebooks and 24 gallery variants,
and both JupyterLab 4.6.4 and Notebook 7.6.3 rendered all 38 inputs with matching source digests.
Notebook 7 reported a model-initialization error on `themes-labels` in the first run. That
notebook and the remaining inputs passed in fresh sessions. JupyterLite 0.8.8 with browser
Python 3.14.2 loaded the identical wheel, rendered the test chart, delivered a click to Python,
and redrew a restyle. A rerun left one widget view. Colab, VS Code and saved static output are
not covered by this check. See `verified-pr57-python-hosts.tar.gz` for the reports.
With the optional dependencies installed, the exact wheel passed all 39 tests without skips.
The installed Dash adapter emitted JSON with the original typed-array values, and Panel
preserved the same values as raw bytes. Both JavaScript assets were present in the wheel.

## Repository hygiene

### BW-43 — Save or drop the `export-configure-text` work · XS · M

The folder `.claude/worktrees/export-configure-text` in the main checkout holds 12 changed files
and 1 new file found nowhere else, on top of `fix/export-configure-text` (`2f42238`). Git no longer
tracks it as a worktree. Commit it to its branch or delete it. **Done when** the folder is gone.

**Status (2026-12-08):** Recovered exactly the 12 changed files and one new changeset on
`fix/export-configure-text` in `59931b85`. Verified the commit tree before removing the orphaned
folder from `.claude/worktrees`. The original files and worktree pointer are retained in
`~/.codex/worktree-archives/holochart/export-configure-text-59931b85`.

### BW-44 — Triage the six `worktree-agent-*` branches · S · M

Six branches carry 4 to 17 commits that aren't ancestors of the branch head
(`worktree-agent-a5afeafd…`, `a60eebf3…`, `a7307254…`, `ad56dcb9…`, `adb5a68d…`, `adb7e9b5…`).
Their work may have been squash-merged. Compare each with `git diff` against the head; delete those
whose changes are in, and open an issue or PR for the rest. **Done when** each is deleted or has
an owner.

**Status (2026-12-08):** All six were integrated. Four had only patch-equivalent commits. The
three unmatched patches on the other two correspond to the integrated heatmap (`84fd921a`),
axe (`ef9ce85d`) and keyboard (`dc2352ba`) commits. The range diffs showed only surrounding
test, lockfile or documentation changes. Removed the six local branch names after retaining
their exact tips under `refs/holochart/archive/bw44/`. No remote refs were changed.

### BW-45 — Triage the 190 untriaged carried-over items · M · M

`docs/planning/carried-over.md` marks 190 open checkboxes of the archived plans as untriaged: done,
obsolete or still open is unknown. Mark each one, and move the still-open ones into v2 or v3. This
file already took the cheap ones. **Done when** no row says untriaged.

**Status (2026-12-08):** Reviewed all 190 rows in the [carried-over ledger](carried-over.md).
Each open row links to its checklist in v2 or v3, and the duplicate dendrogram requests share
one deliverable. A completed local implementation is not counted as a deployment.

### BW-46 — npm trusted publishing (OIDC); retire the token · XS · L

V2-A4, an owner step: configure trusted publishing for the `@mk7s` packages on npm, switch the
release workflow to OIDC, and revoke the long-lived token. A leaked token can publish any package.
**Done when** the release workflow publishes without `NPM_TOKEN`.

**Status (2026-12-08):** The release job already supports OIDC. Its token setup and credential
check now run solely in legacy mode, and the runbook specifies verification before revocation.
Fixed the release linter to check the exact Changesets publish plan rather than repack and lint
the entire workspace for a partial release. The two planned export and MCP tarballs passed
both package linters, and two tests cover subset selection and missing artifacts.
The GitHub repository has no `NPM_TRUSTED_PUBLISHING` variable and still has the token in the
review-protected `npm` environment. This checkout has no authenticated npm maintainer session.
Do not publish the tools-only `alpha.0` pack. A clean npm install reproduced a missing
`createShareLink` export in the older public core. The next Changesets plan now moves all 18
publishable packages in the current workspace to `0.1.0-alpha.1`. Release CI now checks the
planned tarballs together in a clean npm consumer. The old tools-only plan failed that check
and a coordinated set of locally packed artifacts passed on Node 22. Fixed a second partial
release bug by making GitHub release and PyPI steps depend on an actual new `@mk7s/holochart`
publish, not just matching versions among the tools.

Rehearsed the version and pack jobs in an isolated copy of the current workspace. Changesets
produced all 18 `0.1.0-alpha.1` tarballs, and the versioned workspace still installed with a frozen
lockfile. All 18 exact tarballs passed publint and Are the Types Wrong. Commit `a537c703` keeps the
raw geo script in the same script-tag category as the two existing IIFEs while retaining the
normal type check of `@mk7s/holochart/geo` and all other ESM entries. The exact alpha.1 artifacts
also passed the clean Node 22 install and export/MCP smoke check.

PR #57's source still has the renderer-only export package, without the later MCP package or
sharing helpers. Commit `24e12cd4` makes the clean-install probe exercise the rendering API in
both versions and require newer helpers whenever the installed tarball declares them. The new
probe still rejects the broken tools-only `alpha.0` pack. The local review branch
`codex-bw-46-release-integration` at `75f38457` combines the current PR #57 tip and the committed
XS fixes without modifying either checkout. An isolated rehearsal of that exact tree built 17
coordinated `0.1.0-alpha.1` tarballs. Both package linters and a clean Node 22 install passed.
The candidate also passed local lint, tooling typechecks, 91 focused unit tests and all 45
bundle smoke tests. The size job still fails. Clean builds of both the original PR tip
`a7ba92b0` and integration candidate `75f38457` failed the same nine rows with unchanged
budgets. The candidate added no failing rows. The existing bundle size work is tracked in
BW-08. These local checks do not replace the required GitHub checks.

The source and version PRs remain blocked from merging, no publish job is waiting for approval,
and npm still needs a maintainer session for publisher setup. The current Version Packages PR
#56 still has neither tools package. Update and clear the source PR first, then let Changesets
regenerate and verify the coordinated version PR. An owner must approve the bundled first
release for the new package names, then configure trust, verify a protected OIDC publish, and
retire the token. No branch was pushed, and no package, token, or npm repository setting changed.

Added a read-only registry check to the OIDC pack job so an unregistered name stops the release
before approval rather than during publication. The 17-package integration plan correctly
reports `@mk7s/holochart-export` as missing, and the 18-package workspace plan reports both
`@mk7s/holochart-export` and `@mk7s/holochart-mcp`. A read-only check of the other 16 names
passes in OIDC mode. Both exact plans still pass the legacy-mode summary. The check verifies
that public package names exist, not that their trusted publishers are configured.

Integration commit `d00d5526` adds the OIDC check and the Three.js matrix fixes without
changing the release tarball sources. On Node 22, the candidate
still reports all 17 planned tarballs in legacy mode and stops before publish in OIDC mode
because the export name does not exist. The source and version PRs are still blocked, and
GitHub reports no Release run waiting for approval.
The local integration branch is now at `df593bcb`. It includes the Python and docs regression
fixes from BW-09 and BW-10, passes the BW-05 gallery gate with 889 entries, and passes the
BW-04 docs build and BW-07 coverage gate on both Node versions locally.

The next candidate, `5bb72af9`, adds the reviewed BW-06 screenshots and restores the two
biggest BW-08 failures without raising their limits. All 46 packaged browser tests passed,
including the notebook hover case after waiting for the actual pointer event rather than
racing it. The remaining size rows still fail. On this Node 22 build the API report check
also differs only in the hash-bearing declaration filename printed in the existing
core-worker warnings. The npm registry still returns 404 for the new export package, there is
no authenticated npm maintainer session, and neither PR has merged. No release was attempted.

The local integration branch advanced to `3ff38589`. It passes `pnpm size` and the 26-package
API snapshot check on Node 22. The API check ignores the unstable generated filename hash
but still compares the warning, code and file stem. All 709 coverage suites passed, with
9,399 tests passing and two skipped. The two pinned Chromium visual shards passed with
967 tests passing and 104 skipped. The required GitHub checks and publisher bootstrap still
need the source PR and an npm owner. No branch was pushed, and no package or token was changed.

**Status (2026-12-08, exact release artifacts):** Replayed the release from an isolated archive
of `3ff38589` on Node 22 with the pinned pnpm. Changesets versioned all 17 publishable packages
to `0.1.0-alpha.1`, the versioned lockfile still installed frozen, and `release:pack` produced
17 tarballs tagged `alpha`. Publint, Are the Types Wrong and the clean npm export-package
probe all passed on those exact archives. The read-only OIDC check rejected precisely
`@mk7s/holochart-export`, whose package name still does not exist in the public registry.
The candidate is a fast-forward of the unchanged PR #57 head `a7ba92b0` and includes the
current `main` tip `93395d95`. The packed Next webpack check initially stopped on the
Next.js 16.4.0 security check. Updated only the development dependency, fixture pin and
their lockfile entries to [Next.js 16.4.6](https://github.com/vercel/next.js/releases/tag/v16.4.6).
All ten installed-package checks passed with the same checksum-verified tarballs after the
fixture update, including Next webpack and Turbopack. The integration tip is now
`55fc4a1f`. It has not been pushed.

**Exact-tip follow-up:** A clean rebuild from `55fc4a1f` again produced the 17 coordinated
`0.1.0-alpha.1` tarballs. All matched their planned names and versions and pointed their
provenance metadata at `holochart/holochart`. The new archives passed both package linters,
the clean npm export import and all ten installed-package fixtures. Archive checksums were
not all identical to the earlier rehearsal. Differences were confined to type declarations,
JSON serialization and source-map mappings, with no executable JavaScript differences.
The full Node 26 coverage run seeded with the exact PR-candidate SHA passed all 709 files
with 9,399 tests passing and two skipped. The OIDC registry check still reports only
`@mk7s/holochart-export` as missing.

The handoff bundle was imported into a clean repository containing only the current source PR
head. It reproduced `55fc4a1f` and verified a fast-forward from PR #57 without touching the
working checkout. This bundle is the tested 17-package candidate. It does not contain the
newer docs and Python changes from the 18-package workspace.

A scratch audit found that the current workspace's only additional npm package is
`@mk7s/holochart-mcp`. Of nine selected newer small-story commits, seven applied in order
without a conflict on the tested candidate. BW-37 needs its navigation gate added without
dropping the existing search-accessibility plugin. BW-16 needs its API Extractor update
ported without reverting the candidate's newer `diff` dependency. This was a patch
applicability check, not a new release candidate or a hosted CI result.

Both conflict resolutions were subsequently tested on an isolated checkout of `55fc4a1f`.
BW-37 preserves the search-accessibility plugin. Two navigation tests passed, the live
navigation lint reported no findings, and a real VitePress fixture rejected a linked stub
before building as a draft. BW-16 preserves `diff` 9.0.0 and uses API Extractor 7.60.2 with
TypeScript 6.0.3. The offline frozen install, all 17 package builds, and all 26 API report
checks passed. The combined patch reapplies cleanly to the original candidate. No branch
was advanced, and the remaining newer changes were not added to that patch.

**Combined small-story check (2026-12-08).** The two resolved ports plus the other seven
selected commits now apply together to `55fc4a1f` in an isolated checkout. This covers
BW-14, BW-16, BW-18, BW-20, BW-23, BW-37, BW-39, and BW-40. A fresh application of the
32-file patch reproduced the checked files byte for byte. The local build passed for all
17 packages, with all 26 API reports and all 73 size budgets passing. The gzipped classic
bundle was 708.93 kB against 712.5 kB, and the 3D add-on was 120.68 kB against 121 kB.
Node 26 met the coverage floors with 9,408 tests passing and two skipped. The dedicated
hover shard passed all 38 tests, Axe passed 35, and the two text CSP cases passed in
Chromium, Firefox, and WebKit. The dashboard example resized its canvas backing stores
from 442 to 320 pixels when just the container narrowed and removed both canvases on
teardown. Workflow lint and local Pages staging tests passed. This is an optional patch
on the 17-package baseline, not a test of the full newer workspace or a hosted deployment.

**Combined candidate pack (2026-12-08).** A clean archive with the selected patch applied
installed frozen on Node 22, versioned and produced 17 `0.1.0-alpha.1` tarballs. All archive
digests and manifests matched the plan. Compared with the original candidate, only the chart,
core and runtime have changed executable files. Publint, Are the Types Wrong, the installed
export entry point and all ten installed-package fixtures passed. The Python sdist and its wheel
built from the exact chart tarball, passed strict Twine checks, and the installed Python wheel
reported the expected npm and Python versions. OIDC preflight still stops on the unregistered
`@mk7s/holochart-export` name. The combined candidate is `267a53f2` in the
`verified-pr57-selected-s-stories.bundle` handoff. Its tree matches the pack input, and a clean
repository containing only the source PR's ancestry imported it as a fast-forward. The original
candidate and both GitHub PRs are unchanged.

**Shape-legend candidate (2026-12-08).** `3e2b9a21` includes the later verified
small-story ports, including Plotly aliases, image descriptions, map polish, and shape legends
with styled selections. The `verified-pr57-shapes-review.bundle` handoff imported as a
fast-forward of the unchanged source PR. A separate Node 22 rehearsal built 17 coordinated
`0.1.0-alpha.1` archives. The checksums, CycloneDX SBOM, both package linters, the clean npm
export probe, all ten installed-package fixtures, and all 26 API reports passed. The Python
sdist and `0.1.0a1` wheel built from the exact chart tarball passed strict Twine validation and
an installed-wheel smoke test. Read-only OIDC preflight still rejects only
`@mk7s/holochart-export` because the package name is not registered. Neither PR was changed.

**Current 17-package candidate (2026-12-08).** `6357ced6` adds the production docs handoff
and passes the docs quality gates. The `verified-pr57-docs-ready.bundle` imported as a
fast-forward of the unchanged source PR. Repacked all 17 `0.1.0-alpha.1` archives on Node 22
and verified their checksums, SBOM, package linters and all ten installed-package fixtures.
All 75 size checks and 26 API reports passed. The classic script remains 708.91 kB gzipped
against 712.5 kB. The Python wheel built from the exact chart tarball passed strict Twine,
the clean installed smoke test, and a byte comparison with the browser-tested offline widget.
OIDC preflight still identifies only `@mk7s/holochart-export` as unregistered. Nothing was
pushed, deployed or published.

**Required-check follow-up:** `1528909b` fixes the two test-only type errors uncovered on both
Three.js matrix lanes. Both lanes passed all typechecks, package builds, 9,433 unit tests and
all 56 browser tests. Fresh, uncached package builds on Node 22 and Node 26 produced all 402
executable JavaScript files with identical bytes. The coverage runs passed on both Node versions,
with 9,433 tests and two skips each, so the Node 22 coverage replay used byte-identical executable
files from the cached build. Lint, config usage, formatting and tooling typechecks also passed.
`verified-pr57-required-gates.bundle` imports as a fast-forward of the unchanged PR head, and
the two test-only edits do not affect the previously verified release packages.

The follow-up `01685f1` changes only the large-graph interaction fixture. The
`verified-pr57-graph-witness.bundle` handoff includes it and imports as a fast-forward of
the unchanged source PR. The exact package archives and Python wheel are unchanged.

**Remaining owner steps.** Select which candidate to send to
[source PR #57](https://github.com/holochart/holochart/pull/57) and wait for its real CI checks.
After merging it, verify
that Changesets regenerates [version PR #56](https://github.com/holochart/holochart/pull/56)
with the coordinated package versions and export package. The current version PR has no
reported checks. If the regenerated PR has none, use the maintainer trigger in
the [release runbook](../release/releasing.md#maintainer-setup-one-time). Review the pack job
and use the protected first-publish path for the missing name. Configure trusted publishers
near the next approved release, verify a non-empty publish with token setup skipped, and
only then remove the GitHub secret and revoke the old npm token. The last Release run only
updated the version PR. It skipped both pack and publish.

## Left out, and why

**Queue review (2026-12-11).** The BW-01–BW-45 entries carry implementation or disposition notes.
Their local evidence belongs to the named candidate and still needs to carry forward to the
selected release branch where applicable. PRs #57 and #56 both report `BLOCKED`. BW-46 therefore
remains behind candidate selection, required GitHub checks, and npm maintainer setup. The ordered
P0 queue is in [the engineering backlog](backlogv2.md#suggested-waves).

- **Large items**, even when their payoff is large: the plotly.js corpus (V2-E1), the hosted
  render service (V4-R1), GPU binning (V3-S1), versioned docs (V2-I2).
- **Track AG** in `backlogv3.md`: another session is working through it now.
- **`backlogv4.md`**: a draft that isn't committed; its S items mostly need a v2 or v4 M first.
- **Blocked items**: `next` snapshot releases (V2-A4, Changesets refuses), and anything waiting on
  a quiet machine or real GPUs for measurement (V2-A1's benchmark refresh, V2-C1's hand-measured
  GPUs).
- **Owner decisions** with no work behind them yet: ADR-024 to ADR-027 acceptance, the
  `dragmode: 'pan'` default for graphs.
- **Already fixed** while this list was written: `config.debug` is read (`core/src/edit/plan.ts`)
  and the CSP guide documents `worker-src 'self'` for the graph worker, though both were still
  listed as open in `backlog.md`.
