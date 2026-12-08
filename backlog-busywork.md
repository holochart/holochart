# Holochart busywork backlog: small jobs, large payoffs

Jobs that take an hour to two days and pay back as much as a feature: they unblock a release,
remove a failure an agent or contributor hits every day, or close a gap a user notices. Written
2026-12-07 against `a7ba92b` (`npm-release-preflight`, PR #57), from the open items of
`backlogv2.md` and `backlogv3.md`, the untriaged list in
[docs/planning/carried-over.md](docs/planning/carried-over.md), PR #57's CI run 47986669774, and
a sweep of the repository.

This file collects; it doesn't replace. Where an item comes from v2 or v3, that item stays the
source of truth: do the work there and tick it there. The [planning index](docs/planning/README.md)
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

### BW-06 — Add the missing visual baselines from CI · S · L

Examples have no baseline (beeswarm, decisiontree, the 2026 election demos and others), and some
were reported to differ. Download the run's `visual-diff-report` artifact and copy its `__actual__` PNGs into
`tests/visual/__baselines__/` after looking through them
([CONTRIBUTING.md § Visual regression tests](CONTRIBUTING.md#visual-regression-tests)). Look at the
diffs before accepting them. **Done when** both visual shards pass.

**Status (2026-12-08, BW-46 prerequisite):** GitHub run `47986669774` contains 100 distinct missing
baselines and one changed image, not 200 and four. Reviewed the screenshots and the existing
`scene/autorotate` diff. That example freezes its camera, and three local runs in the pinned
CI browser reproduced the hosted image byte for byte. Replayed both shards with the 101 reviewed
images. All 101 passed with unchanged tolerances. Shard 1 passed all 457 tests it ran. Shard 2
passed 509 and timed out taking the screenshot for the unchanged `geo/holes` example. That case
passed in a separate one-worker run, also with unchanged thresholds. Commit `38c0af07` contains
the reviewed release-candidate images. The hosted shards have not rerun.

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
built site. The dev-server checks still need a hosted rerun.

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

### BW-13 — Fix the two cold-import timeouts instead of listing them · S · M

`packages/holochart/src/geo.test.ts` and `graph.test.ts` import the whole bundle from source and
pass 30 s under a full parallel run. They are in `tests/known-flaky.ts` for now. Give them a
longer timeout of their own, or import once in a `beforeAll` with its own limit, then remove both
entries. **Done when** the known-flaky list is empty of them and 10 full runs pass.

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

### BW-18 — Own shard for 3D hover specs; coverage floors for two more · S · M

V2-J3, still open: give the 3D hover specs their own interaction shard (they are the slowest and
the most timing-sensitive), and add coverage thresholds for `components` and `express` at their
measured level. **Done when** V2-J3 is ticked.

**Status (2026-12-08):** Added package-level coverage floors and a CI job summary. The 638
interaction tests partitioned without overlap into 300, 300 and 38, with all 38 dedicated 3D
hover tests passing on one Chromium worker. Node 26 passed all 9,621 workspace tests and the new
coverage floors. Actionlint passed. V2-J3's two bullets are checked, but package-wide floor
coverage beyond the named packages remains part of the broader acceptance.

### BW-19 — Make the declaration build reproducible · M · M

Clean builds emit inferred unions in different orders in 4 or 5 packages (carried-over,
`backlog.md` L468; ADR-015), which can make an API report differ with no code change. Find the
types and annotate them explicitly. **Done when** two clean builds give byte-identical `.d.ts`.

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

### BW-25 — `scattergl` and `scatterpolargl` aliases; one loss warning · S · L

V2-E2 (P0, still open). A Plotly figure with `type: 'scattergl'`, the usual choice for large
data, doesn't render: neither type is registered. Register both as aliases of the GPU-drawn
`scatter` and `scatterpolar`, and warn once per figure listing every dropped trace type and
attribute. **Done when** V2-E2 is ticked; the plotly.py bridge benefits at once.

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

### BW-28 — Geo polish: cropped projections, graticule, hover, warnings · S · M

Carried over (`backlog.md` L746, L807, L878, L879): six projections (`albers`, `bonne`,
`collignon`, `conic equal area`, `conic equidistant`, `hill`) crop the top of their default view; a dashed graticule's
dashes slide while the globe turns; an extruded region's hover doesn't show its elevation; a
failed basemap warns twice. Each is a few lines. **Done when** each has a test or baseline.

### BW-29 — Shared `coloraxis` for heatmap and contour · M · M

Carried over (`backlog.md` L783): `coloraxis` works for marker-coloured traces only, so a heatmap
beside a scatter can't share a colour scale, which Plotly users expect. **Done when** heatmap and
contour read a shared `coloraxis` and one colorbar serves both.

## Cheap features with a wide reach

### BW-30 — Copy chart to clipboard; download data as CSV · M · L

Half of V2-D5: modebar buttons to copy the chart as an image and download the plotted data as
CSV. Pasting into slides is the first thing V4's slide track (V4-S1) needs, and both are common
requests from Plotly users. **Done when** both buttons work in Chromium, Firefox and WebKit.

### BW-31 — `template: 'auto'` follows the system colour scheme · M · L

One bullet of V2-F6: a light and dark template pair chosen by `prefers-color-scheme`, switching
live. Docs sites and dashboards need it, and V4-T1 builds on it. **Done when** the bullet is
ticked, with an interaction test that flips the scheme.

### BW-32 — Wide-form input in Express · M · L

V2-E18: Plotly Express accepts wide data (`y=['a', 'b', 'c']`) in its cartesian builders, and a
lot of real code uses it. Holochart's Express requires long form. **Done when** the cartesian
builders accept wide form and `examples/express/` has one example.

### BW-33 — Modebar buttons for 3D scenes and maps · M · M

V2-F3, and carried over (`backlog.md` L833): scenes and geo subplots have no modebar buttons of
their own (turntable/orbit, reset camera, zoom on maps). Register them from the package that owns
the subplot. **Done when** the bullet is ticked and the interaction suite clicks each one.

### BW-34 — Summary as alt text in exported images · S · M

V3-Y3: exported PNG, JPEG and WebP carry `describe()`'s summary in their metadata, so an image
pasted into a document keeps its description. **Done when** the bullet is ticked and a test reads
the metadata back.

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

### BW-39 — Docs deploy fails loudly; PR preview deploys · S · M

V2-I5: `docs.yml` skips the deploy without an error when the secrets are missing, and PRs have no
preview. **Done when** the first bullet of V2-I5 is ticked.

**Status (2026-12-08):** The workflow fails before building when either Cloudflare credential is
missing and routes same-repository PRs to separate `pr-<number>` preview branches. It does not
request a credentialed job for forks or Dependabot. Actionlint passed and the credential guard
was tested with and without both inputs. The live workflow remains unverified because the
repository does not yet have a configured `docs-preview` environment.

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

### BW-42 — Python package hygiene: public Plotly API, `py.typed`, ruff · S · M

V2-H6: `renderer.py` imports the private `plotly.io._base_renderers`, which breaks without notice
on a plotly release, and the package ships no `py.typed` and runs no ruff or mypy.
**Done when** V2-H6 is ticked.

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

**Remaining owner steps.** Approve updating [source PR #57](https://github.com/holochart/holochart/pull/57)
to the tested integration candidate and wait for its real CI checks. After merging it, verify
that Changesets regenerates [version PR #56](https://github.com/holochart/holochart/pull/56)
with the coordinated package versions and export package. The current version PR has no
reported checks. If the regenerated PR has none, use the maintainer trigger in
the [release runbook](docs/release/releasing.md#maintainer-setup-one-time). Review the pack job
and use the protected first-publish path for the missing name. Configure trusted publishers
near the next approved release, verify a non-empty publish with token setup skipped, and
only then remove the GitHub secret and revoke the old npm token. The last Release run only
updated the version PR. It skipped both pack and publish.

## Left out, and why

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
