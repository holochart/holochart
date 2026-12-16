> **Archived (2026-12-15): not the current plan.** Kept for history and for the story IDs that code and commits cite. Current work is in [backlog.md](../../backlog.md); see the [legacy index](README.md).

# Holochart v2 backlog

The work that takes Holochart from the first alpha to a second-generation release: a wider chart
catalogue, a platform other people can build on, output beyond a browser canvas, and first-class
use from frameworks and Python. Written 2026-10-11 against commit 1e5e4cd, after
`0.1.0-alpha.0` reached npm.

`backlog.md` (ship backlog), `backlog-site.md` (docs site) and `docs/plotly-parity-backlog.md`
(PC01–PC30) stay where they are. This file does not repeat their open checkboxes. It picks up
what they deferred, adds what a fresh review of the code found, and puts both in one order. The
[ID map](#id-map-earlier-backlogs-to-this-one) at the end shows where every earlier deferred item
landed.

**Where things stand**

- 16 npm packages at `0.1.0-alpha.0` in Changesets pre mode (`.changeset/pre.json`), with 40
  registered trace types: Plotly's basic, statistical, scientific, financial, hierarchical and 3D
  families, plus `scattergeo`, `choropleth`, `graph`, `graph3d`, `chord` and `bar3d`.
- One on-screen rendering path: WebGL2 through three.js (`packages/render/src/core/render-root.ts`).
  Browser export supports PNG, JPEG, WebP, SVG and PDF. SVG and PDF can mix vector and raster
  content. Export still needs a `document`.
- The engine has a trace and component registry, but every contract a third party would build on
  is tagged `@experimental` (104 tags in `api-reports/holochart-runtime.api.md`, 477 in
  `holochart-render.api.md`).
- Calc can suspend on promises. The shared worker host serves graph layouts and optional
  `histogram2d`, isosurface, volume, streamtube and complete contour grid/field math. Scatter hover preparation now uses the worker; other hover-index caches remain main-thread work.
- No framework wrappers, no web component, no headless rendering, no CLI.
- `holochart-py` works in JupyterLab and Notebook 7 but sits at version `0.0.0`, is not on PyPI,
  and has no browser-to-Python events.
- The full ESM bundle measures 540.0 kB on CI against a 542 kB budget and a 560 kB hard ceiling
  (`tests/bundle/size/policy.ts`). There is no room for v2 features in the default bundle.
- Phase 3 of `backlog.md` (S3.1–S3.12, the 1.0 exit) has begun: S3.11 / V2-B1 is complete;
  the other exit work remains open.

**What "v2" means here.** No earlier document defines a v2; they speak of alpha, beta, 1.0 and
1.x. This file treats v2 as a scope, not a version number: everything past the alpha's feature
set. Decision 1 below settles how it maps to SemVer.

| Legend   | Meaning                                                                                   |
| -------- | ----------------------------------------------------------------------------------------- |
| P0       | v2 does not ship without it                                                               |
| P1       | Planned for v2; may slip to a following minor                                             |
| P2       | Stretch or exploratory; start only when its condition is met                              |
| S, M, L  | Hours; a day or two for one agent; a multi-agent wave (same as `backlog.md`)              |
| XL       | Several waves. Split into stories before starting                                         |
| Prior ID | Where the item came from: `S`/`GEO`/`G` = `backlog.md`, `E`/`R` = `plan.md`, `PC`, `SITE` |

## Decisions for the owner

Recommendations first. Each changes what goes into the tracks below.

1. **Make the breaking contract changes before the 1.0 freeze, and ship the rest additively.**
   Async calc (V2-B2), renderer-neutral types (V2-B3), the scale registry (V2-B4) and the wider
   hover and selection queries (V2-B6) all change `@experimental` types today at no cost. After
   S3.5 freezes them, each one is a major version. Recommended: track B lands first and becomes
   the 1.0 contract; tracks C–J then ship as minors, and "2.0" is used only if something later
   forces a break.
2. **New chart families go in opt-in packages, never the full bundle.** With 2 kB of headroom,
   tile maps, ternary, Smith, carpet and vector fields each need their own package or a lazy
   chunk, as geo and graph already do (ADR-026). Recommended: adopt this as a rule and add
   prebuilt CDN variant bundles (V2-G4) so script-tag users are not left out.
3. **Pick the vector export approach before sizing it.** SVG export (V2-D1) is either a second
   draw path per primitive (true vectors, XL) or a raster image wrapped in SVG with vector text
   and axes (M, and what most "SVG export" users would call a disappointment). Recommended: true
   vectors for 2D cartesian, pie and polar first; raster fallback, clearly labelled, for 3D.
4. **Accept ADR-027 and build tile maps on MapLibre as an optional peer.** It is the largest
   missing Plotly family and the spike already recommends the overlay-canvas design.
5. **Keep WebGPU out of v2's commitments.** Do V2-B3 so the public types stop naming
   `WebGLRenderer`, run a spike, and decide the backend (V2-C10) on its numbers.
6. **Treat Python as a first-class deliverable.** V2-H1 and V2-H2 are P0 here. The bridge is
   built and tested across 27 matrix legs but cannot be installed.
7. **Keep the parked list parked.** HDR, the video package, shader hooks and the 2.5D extras stay
   in track K until the Plotly corpus gate (V2-E1) is met, as PC:563-566 already says.
8. **Non-goals stay non-goals:** pixel-identical Plotly output, Plotly `transforms`, a Dash-style
   app framework, and a fallback for browsers without WebGL2 (PC30). Reopen the last one only if
   V2-D1 produces a Canvas-free draw path that makes it cheap.

---

## Track A: close out v1

Prerequisites. None of this is new scope; v2 work built on top of it will be wrong or blocked
without it.

| ID    | Item                                             | Pri | Size | Prior ID       |
| ----- | ------------------------------------------------ | --- | ---- | -------------- |
| V2-A1 | The documents describe the alpha that shipped    | P0  | S    | S1.1, S1.5     |
| V2-A2 | Decide the ten Proposed ADRs                     | P0  | M    | S3.6, GEO1     |
| V2-A3 | Close the open ship-backlog residue              | P0  | L    | S2.x, R3 bugs  |
| V2-A4 | Leave alpha: beta criteria, then the stable line | P0  | M    | S1.1, PC:83-87 |

### V2-A1 — The documents describe the alpha that shipped · P0 · S · ✅ Done (2026-10-11)

Evidence: `npm view @mk7s/holochart dist-tags` returns `0.1.0-alpha.0` on both `latest` and
`alpha`, yet `README.md:19`, `CONTRIBUTING.md:4`, `apps/docs/roadmap.md:51`,
`packages/locales/README.md:7`, `backlog.md:9` and PC:46 say nothing is published.
`ARCHITECTURE.md:7` says "pre-alpha (milestone M0)", lists packages that do not exist
(`compat-plotly`, `react`, `apps/playground`, `apps/bench`, `tools/mock-runner`; lines 71–77) and
indexes ADRs only to 018 of 029. `apps/docs/roadmap.md` shows M6 "in progress" and the globe as
planned; both are built. `docs/release/initial-release.md:83-84` contradicts
`browser-support.md:18-19` on Firefox and WebKit CI.

- [x] Fix the "not on npm" statements in the six files above. Whether `latest` should point at
      an alpha is decided in V2-A4.
- [x] Rewrite `ARCHITECTURE.md` status, package table and ADR index from the tree as it is.
- [x] Rewrite `apps/docs/roadmap.md` around this file's tracks; drop milestone version numbers
      that no release will carry.
- [x] Tick or reword stale checkboxes in `backlog.md` (S1.1, S1.6, `stripInternal` at B:89 against
      B:445) and mark `docs/plotly-parity-backlog.md` items PC07, PC14, PC16 and PC21 against the
      work that landed after 2 Oct.
- [ ] Refresh `docs/perf/gpu-benchmarks.md` after V2-C1 gives numbers from a quiet machine.
      `docs/spikes/README.md` is refreshed (V2-A2).

Found while doing it, and done:

- [x] The whole getting-started path told readers to clone and build. The published alpha was
      installed clean from npm, bundled with Vite 8 and drawn (2D, 3D, a choropleth, PNG export,
      no request outside the page's origin), and the jsDelivr script-tag build was drawn too.
      `apps/docs/.vitepress/release-state.ts` now says npm is published and smoke-tested, and
      the installation page, the three quick starts and eleven other pages lead with npm or the
      CDN, pinned to `0.1.0-alpha.0`.
- [x] The docs said the Python bridge, maps and graphs were missing from public `main`. They are
      on it. The bridge is still not on PyPI (V2-H1).
- [x] `docs/release/browser-support.md` and the installation page called Firefox "tested
      nightly". It never was: see V2-A3.

Left as they are: `plan.md` (its status line and ADR table are the plan as written) and the
published changelog of `0.1.0-alpha.0`, which says Firefox and Safari are not tested in CI.

Acceptance: a reader of README, roadmap, ARCHITECTURE and CONTRIBUTING gets one consistent
account of what is published and what exists.

### V2-A2 — Decide the ten Proposed ADRs · P0 · M · ✅ Done (2026-10-11)

Evidence: ADR-004, 005, 011 and 023–029 are still Proposed, and code for 023–029 has shipped.
ADR-025 and ADR-029 rely on the unaccepted ADR-011. Spikes C (text) and D (viewports) were never
measured (`docs/spikes/`).

- [x] Run spikes C and D; accept or replace ADR-004 and ADR-005. — Both measured on a machine
      under load (`docs/spikes/c-text.md`, `d-viewports.md`); both ADRs accepted by the owner.
      ADR-005 was accepted without the opt-in DOM text mode, which was never built.
- [x] Accept ADR-023–026 and 028–029 as built, or record what must change. — Accepted by the
      owner. ADR-026 and ADR-029 say in their status what acceptance does not cover. The UN
      geodata terms in ADR-024 matter only if someone proposes shipping Plotly's current files.
- [x] ADR-011 is decided by V2-B2; ADR-027 by decision 4. — ADR-011 left Proposed by the owner
      until V2-B2 has a prototype. ADR-027 accepted as the design for V2-E3.

Acceptance: no ADR is Proposed while its code is in a published package. Met: the one Proposed
ADR (011) has no engine code.

### V2-A3 — Close the open ship-backlog residue · P0 · L · 🟡 Partly done (2026-12-13)

The local fixes have unit and browser coverage. Hosted verification of the integration branch
remains open. The December 13 check found both latest nightlies on `main` green.

- [x] Text-dependent trace extremes were measured before the font loaded and never again. A font
      change now reruns only the stages that measured text (bars with outside labels, histogram,
      waterfall, funnel, graph box nodes).
- [x] `ready`, `newPlot` and `react` never settled when a fallback font could not be fetched or
      the text worker was blocked. They now settle after at most about 10 s, with one warning.
      On December 13 both classic-script CSP tests passed in each of Chromium, Firefox and
      WebKit in the pinned Linux image. The browser support page now records the current behavior.
- [x] Strict mode validates every edit, a rejected update leaves the figure as it was, and a
      multi-part update applies nothing if any part is invalid.
- [x] `BigInt64Array` and `BigUint64Array` data; Plotly's `{ dtype, bdata, shape }` arrays on
      input (traces, dataset columns, layout, box and violin positions).
- [x] A plain color list as `colorscale`; a warning for an unknown colorscale name; contour's
      color domain from the resolved levels; `image` on a log axis; histograms in the bar layer.
- [x] `eraseActiveShape` is exported. Examples `shapes/draw` and `line/streaming` exist.
- [x] Planning IDs ("(E6.7)", "M1") are out of 34 attribute descriptions and one error message.
- [x] The two macOS-only visual failures (`demos/tqqq-soxl/*`) are annotated, not failed, when
      the suite runs off Linux outside CI (`tests/visual/platform.ts`). CI gates them as before.
- [x] The `scatter3d` Delaunay property now checks validity exactly and excuses a Delaunay
      violation only where float arithmetic cannot decide; its wall-clock limit is a work count.

The October 11 audit found both nightly workflows on `main` failing.

- [x] Property tests failed 16 of 17 nights. Four causes fixed: a matched axis kept a
      template-only `range`, so defaults were not idempotent (product bug); the radial tree let
      ring neighbours overlap (product bug); a warn-once test was not repeat-safe; the globe-mesh
      tolerance ignored float32 rounding, and its shrinking took 826 s.
- [x] The browser nightly failed every night since it began on 2026-10-04, and Firefox was never
      tested: headless Firefox has no WebGL in the container. Its legs now run under `xvfb-run`,
      where a probe in the same container got WebGL2. Hosted December 9–11 runs confirm Firefox draws.
- [x] Look at what Firefox on Linux fails once it can draw. See the dated replay below.
- [x] Replay the seven historically failing WebKit interactions and the notebook bundle test.
      All historical cases passed on December 13 in the pinned Linux image, along with two
      extra context-restore cases and the four added notebook cases. See
      [browser support](../release/browser-support.md#nightly-runs). A hosted run of the
      updated branch is still needed.
- [x] Browser and property nightly failures on the default branch open or update a tracking
      issue (V2-J1). The report is deduplicated per Actions run. `actionlint` and mocked create,
      update and replay checks passed. Hosted verification is pending.
- [x] The property harness reports only repetitions that added a failure. A regression test
      alternates failures and passes and verifies that replay lines appear on the two failures.
- [x] The repeat run found 19 failures in render and traces-graph. Tests now start with fresh
      loader, atlas and warning state where needed and allocate worker-transfer buffers per run.
      All 2,472 tests in the two packages passed with two extra repetitions.

**Firefox replay (2026-12-11).** The latest Firefox interaction and bundle jobs passed. The
100-round shared-geo leak case on `93395d95` measured 1.02 and 1.06 additional GL buffers per round
against its allowance of 1. On integration revision `157fa858`, the existing text-buffer
ownership fix and zero-growth check passed two 100-round replays. Each measured 36 live buffers
after warmup, at midpoint and after the last round. The integration checkout still needs a hosted
nightly run. Replay with `LEAK_CYCLES=100`, `HOLOCHART_BROWSER=firefox`, `xvfb-run` and the
`geo \(shared\)` filter in the pinned Playwright image.
[Firefox leak job](https://github.com/holochart/holochart/actions/runs/48873365633/job/150295495181).

**Local verification (2026-12-11).** `pnpm verify` passed with four Vitest workers and a fixed
fast-check seed. The pinned Linux image passed all seven geo restore cases on Chromium and
Firefox. WebKit passed all six recovery cases twice and skipped the known teardown failure.

Follow-up from the [archived ship backlog](backlog.md):

- [x] Destroying a chart after a context restore logs one `INVALID_OPERATION: delete` per GPU
      object (S2.2). Explicit teardown reproduced the WebKit failure in six geo cases on December
      11, including 3D and shared contexts. The focused shared-geo probe traced 24 buffer deletes
      and four vertex-array deletes to geometry listeners from the lost context. The fix releases
      geometry used by registered viewport primitives while the context is lost. A unit regression
      covers deduplication and caller-owned scene geometry. All seven
      pinned teardown cases pass on Chromium, Firefox and WebKit, with two repetitions on WebKit.
      API reports match for all 34 packages. Both packaged 3D worker interaction cases passed
      on retry after the bundle build finished. Scoped `pnpm verify` passed, including all 4,505
      related unit tests. The full Chromium interaction run reported 640 passes, two skips and
      three cases that passed on retry. Its three failures passed their focused checks after
      the packaged scripts were built and the graph timing assertion was fixed. BW-08 records
      the candidate's bundle measurements.
- [x] Line baselines regenerated in the pinned container (S2.8), with a new one for
      `shapes/draw`. The full visual suite ran there: 859 pass. Five graph pictures moved by a
      few dozen pixels (`graph/dependencies`, `hive`, `large`, `layered-cycle`,
      `layered-orthogonal`), all from the font fix: node boxes and label culling now use the
      loaded font's widths. Their baselines are regenerated. The container was arm64, where the
      unchanged code matches every CI baseline; a CI run has not confirmed the new ones.
- [x] Shape legend entries ship under V2-F4. Annotation hover labels remain open under V2-D4.
- [x] V2-B7 implemented or documented the inactive config keys. `pnpm lint:config` checks
      their runtime readers and compatibility notes. Worker guidance now covers the traces that
      share the calc host.
- [x] Audit writes made by interactions in strict mode. On December 13, Chromium passed 18
      existing interaction checks after each fixture enabled `config.strict` through
      `chart.update` and confirmed the setting. The checks covered annotation anchors and tails,
      date range breaks and slider drags, shape drawing, editing and erasing, grouped legend
      visibility, Sankey node dragging, and box and lasso selection edits. The event, figure
      state and pixel assertions ran with strict mode enabled.
- [x] The [carryover ledger](carried-over.md#backlogmd) accounts for all 108 open
      checkboxes outside Phase 3 in the historical ship backlog at `af10fa3a`. Remaining geo,
      graph, context, keyboard, translation and browser work has current stories or carryover
      entries.

**Chromium comparison (2026-12-11).** The `contour/smoothing` snapshot differs from its checked-in
baseline by 60.1% on both the integration and candidate revisions. Their rendered PNGs have
identical SHA-256 checksums. BW-29 records the intentional shared-coloraxis change and refreshes
the baseline. The full visual run passed 968 cases and skipped 105. The contour was its sole
failure and passed a separate check after regeneration. The offline interaction run could not
fetch the Parquet extension or the Unicode font index. With networking enabled, the Parquet case,
both indicator leak cases, and glyph generation with and without workers passed their focused replays.
The large-graph interaction also checked for a pending layout before calc started on both
revisions. It now waits for a pending calc or completion and still requires the pending state.
The focused 10,000-node replay passed its frame, responsiveness and position parity assertions.

**Stats scratch test (2026-12-11).** The initial candidate `pnpm verify` passed 4,504 tests and
timed out once comparing the inputs and outputs of fifty histogram requests. The unchanged test
used about 26 seconds on its focused replay. Native deep comparison preserves the input, output
and retained-result assertions and reduced the focused test file's execution time to under one
second. Both scratch-pool files passed with two extra repetitions. The final verification run
passed after the test added its Node type reference.

The fixes added 2.13 kB to `partial: core + scatter` and 1.28 kB to `partial: basic`, which put
both over budget. The owner raised them, 157 to 159 kB and 250 to 252 kB, with ledger lines in
`tests/bundle/size/policy.ts`; the measurements are in `docs/release/bundle-size.md`.

- [x] The integration build passed the local size gate for `partial: core + graph` at 224.1 kB
      gzipped against its 242 kB limit.
- [x] Full ESM passed the 531.56 kB working-room gate at 523.38 kB gzipped. All 122 local size
      limits passed on `2f463dde`.

**Bundle recheck (2026-12-11).** The integration artifacts now measure 223.23 kB against 242 kB
for core + graph, and 523.95 kB against the 531.56 kB full ESM working-room gate. Both pass
locally. BW-08 records the three other rows above budget. Hosted calibration remains open.

**Graph image export (2026-12-13).** The pending-layout assertion failed on the base revision and
during the V2-E9 browser run. The test now holds the real worker's first layout request until the
image export starts. It still compares the PNG with the settled chart.
The updated case passed six isolated Chromium repetitions and two each in Firefox and WebKit.
All seven cases in the Chromium large-graph file passed together.

**Hosted check (2026-12-13).** The latest scheduled runs for upstream `main` at `93395d95`
passed all nine browser and leak jobs and all four property shards.
[Browser and leak run](https://github.com/holochart/holochart/actions/runs/49017447619) and
[property run](https://github.com/holochart/holochart/actions/runs/49012240092).

- [ ] Confirm both nightlies and bundle calibration on the integration revision once it reaches CI.

### V2-A4 — Leave alpha: beta criteria, then the stable line · P0 · M · 🟡 Partly done

Evidence: `docs/release/releasing.md:145-173` lists post-publish steps 11–12 (docs pinned to the
published version, trusted publishing) and the `pre exit` sequence; none is done. No canary or
snapshot release exists. Three documents give three beta bars (B:16-20, P:1922, PC:83-87).

- [x] Write one beta bar and one 1.0 bar. — Drafted in `docs/release/release-criteria.md`, with
      each criterion's state and its item here. It makes two choices and leaves one question
      open; the owner has not confirmed it, so the other three bars are not deleted yet.
- [x] Release step 11, docs pinned to the published version. — Done under V2-A1.
- [ ] Switch npm publishing to trusted publishing (OIDC) and retire the token. An owner step on
      npmjs.com; the workflow already supports it (`NPM_TRUSTED_PUBLISHING`).
- [ ] Add snapshot releases from `main` under a `next` tag. — Blocked: Changesets refuses
      snapshot versions in pre mode ("Snapshot release is not allowed in pre mode"). Possible
      after `pre exit`, or with a tool outside Changesets.
- [x] Decide whether `latest` should point at an alpha. — Already decided and written down:
      until the first stable release `latest` follows the newest alpha
      (`docs/release/versioning.md`, "Before 1.0").

Acceptance: a contributor can read one page and tell what blocks beta and what blocks 1.0.

---

## Track B: engine contracts

The changes that are free today and breaking after the plugin API freezes. See decision 1.

| ID    | Item                                            | Pri | Size | Prior ID             |
| ----- | ----------------------------------------------- | --- | ---- | -------------------- |
| V2-B1 | Split `chart.ts` into pipeline stages           | P0  | L    | S3.11                |
| V2-B2 | Async calc contract and worker calc             | P0  | XL   | S3.7, E16.5, ADR-011 |
| V2-B3 | Renderer-neutral public types                   | P1  | M    | ADR-009              |
| V2-B4 | Scale registry: symlog and custom scales        | P1  | M    | E22.4                |
| V2-B5 | Subplot registry; `makeSubplots` for every kind | P0  | M    | —                    |
| V2-B6 | Hover and selection queries beyond x/y          | P1  | M    | —                    |
| V2-B7 | Declared-but-dead config: wire it or remove it  | P0  | S    | S2.10 residue        |
| V2-B8 | Freeze the plugin API                           | P0  | L    | S3.5, E22.1–6, S2.13 |

### V2-B1 — Split `chart.ts` into pipeline stages · P0 · L · ✅ Done (2026-10-11)

At `v1.0`, `packages/runtime/src/chart.ts` was 3,756 lines and held the update plan, the settle
loop (up to 8 passes), axis handling and the export source. V2-B2, V2-D1, V2-D3 and V2-C10 all
need that pipeline boundary.

- [x] Extract mount, scheduler, settle loop, selection and export into modules with their own
      tests; `Chart` keeps the public surface.
- [x] No API report change; the 90% runtime coverage threshold holds per module.

`chart.ts` fell from 3,756 lines at `v1.0` to 737 after the B1 split. The extracted modules in
`packages/runtime/src/pipeline/` also own edits, calc, axis state/layout, views, descriptions and
animation entry. `run.ts` exposes the pipeline boundary used by V2-B2's async calc work.
All new modules are below 800 lines. The split preserves the public API; the separate V2-B2
contract changes are documented below. `vitest.config.ts` checks the four 90% coverage metrics
for each module. Tests
cover batching, rollback, text/font settling, failed lazy loads, teardown, selection and export
sources. Animation hooks are built in the existing lazy animation chunk.

- [x] Split the remaining oversized contracts, pointer controller, keyboard controller and
      interaction test. `contracts.ts` is a type-only facade over contract families;
      `fx/interaction.ts` delegates to `fx/interactions/`; keyboard helpers are in
      `fx/keyboard-utils.ts`; twelve scenario files share an explicit interaction-test harness.
      Original import paths and interfaces remain available.

| File                     | Before | After |
| ------------------------ | ------ | ----- |
| `chart.ts`               | 3,756  | 737   |
| `contracts.ts`           | 1,396  | 93    |
| `fx/interaction.ts`      | 1,687  | 121   |
| `fx/keyboard.ts`         | 900    | 675   |
| `fx/interaction.test.ts` | 1,268  | 168   |

- [x] `tests/architecture/runtime-file-size.test.ts` keeps every runtime TypeScript source and
      test within 800 lines. All runtime files pass; the largest is `chart.ts` at 745 lines after subsequent contract work.

Local verification: all 8,548 unit tests pass in a run with no concurrent package build. The
runtime/architecture coverage run passes 1,075 tests and every extracted module's four 90%
metrics. All 22 package typechecks and tooling typechecks pass; all 17 API reports match.
The 68 selected Chromium checks cover scatter, selection, touch, 2.5D, cartesian/graph/3D
keyboard navigation: 67 passed together and the double-tap check passed on an isolated rerun
after its failed trace showed tap commands 324 ms apart, beyond the configured 300 ms window.
ESLint, formatting, the size-policy tests and all local bundle-size gates pass.

Completion recheck (2026-10-12): 1,259 runtime, graph-worker and architecture tests pass in
130 files with coverage scoped to runtime. Runtime coverage is 99.22% lines, 98.47% functions,
95.15% branches and 98.11% statements; every extracted module passes its four 90% gates.
The file-size guard covers all 211 runtime TypeScript files, with `chart.ts` largest at 745 lines.
Subsequent contract additions bring the `contracts.ts` facade to 99 lines;
`fx/interaction.ts` remains at 121. Runtime typechecking, ESLint, formatting and all 16
package builds pass.
All 21 API reports match the current declarations. The B1 splits preserve the public
signatures and original import paths; separate B2, B3 and B6 contract additions are recorded
in their own sections. No runtime source or test remains oversized.

Current workspace recheck (2026-10-12): all 221 runtime TypeScript files remain within
800 lines (largest: `chart.ts`, 745). The runtime, graph-worker, architecture and runtime
integration coverage run passes 1,285 tests in 138 files and all configured runtime gates:
99.23% lines, 98.49% functions, 95.21% branches and 98.13% statements. Runtime typechecking,
ESLint and formatting of the extracted contract and interaction files also pass.

Final contract/interaction recheck (2026-10-12): all 222 runtime TypeScript files remain
within 800 lines; `contracts.ts` is 99 lines and `fx/interaction.ts` is 121. The runtime,
graph-worker, architecture and runtime integration run passes 1,287 tests in 138 files.
Runtime coverage is 98.65% lines, 96.95% functions, 94.86% branches and 97.57% statements;
all configured gates pass, including each extracted interaction module's four 90% metrics.
The aggregate includes the subsequently added lazy-view adapter. Runtime typechecking,
ESLint, formatting and the file-size guard pass. No additional source split is required.
All 16 package builds pass. The core-worker API report's generated declaration filename
in eight warning comments was refreshed; exported signatures are unchanged.

Acceptance: no file under `runtime/src` exceeds about 800 lines and the API report diff is empty.

### V2-B2 — Async calc contract and worker calc · P0 · XL · In progress (2026-12-13)

At `v1.0`, `TraceModule.calc` returned `Calc`, not a promise; the only async hook was
`ctx.recalc()` (`packages/runtime/src/contracts/trace.ts`). `config.worker` is declared "Run the calc
stage in a Web Worker (ADR-011)" (`packages/core/src/config/schema.ts:176-181`), but the runtime
had no worker host; graph owned its transport and sliced fallback.
Isosurface extraction "runs synchronously in calc for now" (`traces-3d/src/isosurface/extract.ts:41`),
and a 1M-point flatbush build takes 148 ms on the main thread (`docs/perf/`).

- [x] Let `calc` return a promise; define how the settle loop, `chart.ready`, `toImage` and
      `react()` cancellation treat a pending calc.

      The contract accepts `PromiseLike` from calc and streaming calc. The pipeline suspends
      before cross-trace calc, extremes, category sorting, layout and drawing; a category reorder
      also waits for its second calc. `CalcContext.signal` aborts when any newer update supersedes
      a suspended calc or the chart is destroyed. Late results and rejections are consumed without
      committing or emitting `afterplot`. Interrupted callers, including first-draw `ready`, follow
      the latest completed draw or its failure; destruction resolves them without drawing. Text
      settling hands earlier callers to a newer pending calc. `toImage` waits for the offscreen
      chart's own calc and captures the figure independently of live work. Synchronous traces keep
      their original microtask/frame timing; `SyncTraceModule` preserves the narrower return type
      for built-in modules whose calc other modules call directly. A later failed calc now
      invalidates the entire partial batch: even
      traces that computed before the failure retry on the next update. A style-only request
      cannot reuse old geometry. Dirty traces report no calcdata while computation is pending;
      category-order second passes invalidate every affected trace before any await.

- [x] A worker host in runtime with transferable calcdata, a main-thread sliced fallback (the
      graph package's pattern) and a strict-CSP path. The optional `runtime/worker` subpath
      exposes request transport, a cooperative iterator handler and ownership/transfer helpers.
      The same protocol runs in the worker and main-thread fallback. Cancellation, owner
      replacement, startup/crash fallback, late responses, iterator cleanup and handler failures
      are tested; an explicitly moved input is never retried after worker loss. Progress snapshots
      preserve an algorithm's live buffers. A packaged standalone graph worker runs with
      `worker-src 'self'`, `script-src 'self'`, and no blob/eval allowance.
- [x] Move isosurface, volume, streamtube, 2D binning, contour and the hover index build onto it.
      The worker default and end-to-end first-draw acceptance remain open below.

      `histogram2d` now uses the host when `config.worker` is true, or under `auto` at 100k
      samples. The default remains false. Automatic bin sizes, shared groups, aggregation,
      normalization and cell sample indices run in the worker or cooperative fallback. Only
      binning data, group references and axis specifications cross the boundary; original input
      buffers stay attached. Native synchronous calc is retained for throughput. Worker calc
      records the resulting color extent on the page after cancellation checks. A hosted
      `setStatsWorkerUrl` path supports strict CSP. Script-tag builds load an optional ESM client
      and standalone worker beside the script. The threshold is provisional until end-to-end
      measurements; `histogram2dcontour` now suspends for binning and complete contour-field
      math. Raw contour grid construction and coordinate preparation now use the same host.

      Isosurface and both volume modes now use the shared host. Grid validation, axis/value
      conversion, paged tetrahedral extraction, mesh positions and raymarch texture packing
      yield in fallback. Large buffers are copied in slices before transfer, preserving aliases
      and keeping original buffers attached. Cancellation covers copying and hosted-URL changes.
      Value extents and shared coloraxis domains are deferred; layout's early colorbar lookup
      does not scan a field before calc. Native default calc remains synchronous. `set3DWorkerUrl`
      supports a hosted standalone worker. The 3D IIFE add-on loads optional calc/worker siblings
      only on request. The 256³ first-draw latency gate is still failing, as recorded below.

      Streamtube grid detection, vector scaling, default/explicit starts, RK4 integration,
      divergence/radii, output columns and autorange bounds now use that same worker. Native
      synchronous calc is retained; `auto` provisionally uses the worker at 100k field nodes.
      Sorting and integration yield in fallback; paged outputs avoid large growth copies.
      The early norm/coloraxis scan is deferred until the cancelled-result checks pass.
      Original field buffers stay attached, and the hosted URL and IIFE client serve every
      3D field task through the same transport. Tube-ring geometry still builds in the view
      because it depends on the scene transform resolved after calc.

      Contour-field math now uses the stats worker or sliced fallback: gap filling, presence
      masks, marching squares, Bezier smoothing, clipping, filled regions, constraint composition
      and conversion from index to data coordinates. Stable gap-order buckets and paged path
      storage avoid unbounded sorts and growth copies; large loops and output copies yield.
      `contour` sends raw grid/coordinate inputs for preparation in the task; `histogram2dcontour`
      suspends for binning and field math. Default/false calc stays native and synchronous, with a
      provisional 100k-cell auto threshold for fields. Cancellation precedes color-extent commits.
      Grid preparation now defers value statistics and native gap filling to the field task;
      returned raw/filled statistics keep descriptions from rescanning the result on the page.
      Stats and 3D share runtime's private, alias-preserving sliced copier. Chart cancellation
      and hosted-URL changes also stop pre-dispatch copies, with original inputs retained for
      fallback. The contour task now builds matrices/column grids, converts and aligns coordinates,
      sorts distinct values, reindexes categories, drops cells in range breaks and constructs edges
      before field math. Every large loop/copy yields in fallback, including wide single-row grids.
      A non-enumerable built-in scale marker works across the IIFE/client boundary; changed or
      hand-built mappings retain their original context for sliced fallback. Transport validation
      checks break maps without rebuilding the page's category maps. Original heatmap imports and
      native calc interfaces remain available through the Sci facade. Auto uses a provisional
      100k-sample or estimated-cell threshold for raw grids; the default remains false.

      Scatter now prepares its point tree, sorted-axis flags, marker-radius maximum and bounds
      on the Basic worker after final stacking/category calc. The awaited `prepareInteraction`
      hook keeps affected calcdata hidden until every hook finishes, before extremes/layout/views.
      Native/default and small-auto calls stay synchronous and lazy. Prepared caches survive
      style/transform-only runs; calc, cross-trace and streaming changes force fresh preparation.
      Signals and hosted URL changes cancel even while the client imports; private transfers retain
      originals for worker-loss retry. `setBasicWorkerUrl` supports strict CSP, and the IIFE loads
      optional basic calc/worker siblings. The follow-ups below cover projected and generic
      picking. First-draw latency and the default policy remain open.

      Projected preparation now has an explicit stage: `prepareInteractionStage: 'layout'`
      waits after autorange, automargins and cross-trace layout, before trace/component views.
      The original/default calc stage retains its ordering. Both stages hide their affected
      batch, share cancellation/failed-batch retry and contribute debug timings.
      `scatterpolar` uses the Basic worker for first-draw and pipeline-update projected trees,
      after its final radial/angle mapping and clipping. False/default/small-auto retain native
      lazy construction. Worker/auto preparation shares the original Basic transport and
      private-copy behavior; if a subplot changes during an await it repeats for the latest
      version. Style-only updates reuse prepared trees. Projection math remains on the page.
      `scattergeo` now uses the same layout-stage preparation once its projection and locations
      resolve. Rotation/rebasing produces new projected positions; an in-flight change repeats
      preparation. Affine pan/zoom retains the base positions and prepared tree. Orthographic
      clipping and lazy-loaded Mollweide use the existing Basic worker and sliced fallback.
      On December 13, hover after a direct view change gained the same worker preparation and
      sliced fallback. Repeated hover on one projected frame shares the index job. A result
      refreshes hover only if its trace and projected positions are still current. Chromium
      passed the worker and blocked-worker cases for two successive rotations, matching the
      source point from native picking and discarding the superseded hover refresh.
      The related Chromium interaction run passed 109 cases. Four visual comparisons,
      five classic bundle checks and all size gates passed.

      Generic 2D picker follow-up (2026-12-13): promise-returning
      picks prepare indexes for sources of at least 1M points. The full chart bundle uses the
      existing Basic calc worker. The standalone renderer can accept that transport and otherwise
      prepares the tree in slices. Requests for the same source version share one job. Source
      changes, viewport removal and a synchronous pick can supersede work. A new query still uses
      the latest transform, and synchronous picks continue to return in the calling event.
      The picker and Basic worker unit suites passed 132 tests. Three paired Node runs on the busy
      Linux host loaded the packaged renderer's lazy picker and queried the same 1M points. A
      queued timer fired after a median 769 ms during synchronous picking and 69 ms during sliced
      preparation. Median completion was 768 ms for the synchronous pick and 3.06 seconds for the
      sliced pick. Reading the source into typed arrays still runs on the main thread.
      Chromium, Firefox and WebKit each passed the packaged same-origin worker case and the
      CSP-blocked fallback case. The relevant Chromium interaction and visual suites passed 19 and
      17 cases, with one visual skip. The full Chromium bundle suite passed 103 cases with one
      native clipboard skip. All 122 size limits passed. The ESM preparation chunk is 420 bytes
      gzipped and reuses the existing pure point-index code. Scoped verification passed 4,541
      tests across 371 files after generating the ignored MCP docs fixtures in the worktree.

      Graph node indices now prepare after resolved calc through the same graph worker connection
      and hosted URL as layouts. Private copies retain original coordinates; filtering hidden
      nodes, calculating node padding and packing the tree yield in fallback. Frame stamps reject
      stale results and trigger a fresh build before adoption; style/transform-only runs reuse
      the prepared tree. Pending layouts defer preparation until their resolved calc pass.
      The task returns only the packed tree and padding; queries retain the original frame
      coordinates, avoiding a second pair of page-side arrays. Public prewarms and the copied
      lazy client share both the worker and its host ownership.
      Protocol 3 detects older hosted workers instead of leaving the new task unanswered.
      Layout request/response signatures remain available.

      Graph link-index follow-up (2026-12-11): opted-in 2D graphs prepare the hover grid after
      the view resolves scale and level of detail. The companion worker uses the runtime calc
      host, transfers private copies of the drawn geometry and returns the packed grid. The
      view cancels superseded jobs and uses the native index for animated or dragged frames
      and for hover before the result arrives. Where the worker cannot start, grid preparation
      yields between slices.

      Moving graph link follow-up (2026-12-13): when a worker-enabled graph redraws all its paths,
      hover can reuse a nearby frame’s grid. It expands the query by the largest vertex movement
      in each axis and measures distances on the drawn paths. A large move or a topology change
      uses a direct scan while one fresh grid is prepared. New frames share that pending request.
      Chromium verified a nearby and a distant move with the packaged worker under strict CSP.
      In three local Node runs over 25,000 links, median preparation and query time was
      0.83–0.93 ms with reuse and 7.12–7.82 ms when rebuilding the grid. The measurement covers
      index preparation and candidate lookup after geometry exists. Scoped verification passed
      518 tests. Pinned Chromium passed 64 graph-related interaction cases and 72 visual
      comparisons, with 11 visual skips. Two interaction cases and three visual cases needed
      isolated reruns after a dev-server reload or startup timeout. The packaged headless check,
      all 36 API reports and all 122 size limits passed. Core plus graph was 224.1 kB gzipped
      against a 242 kB limit.

      The packaged layout worker stays at 34,957 of 35,000 gzipped bytes. The companion is
      2,026 of 2,200 bytes and its lazy client is 642 of 850 bytes. Combining both tasks in the
      original file exceeded its cap even after a second minification pass. A Chromium test
      under a strict same-origin policy loaded both packaged files, checked populated hover
      grids before and after zoom, and verified the drawn geometry buffers remain available.
      Both worker files are in the pnpm tarball. Scoped `pnpm verify` passed with 597 tests,
      and the graph and worker-boundary suite passed 1,274 tests. The six graph bundle checks
      passed. Pinned Chromium passed 34 graph visual
      comparisons and completed 71 graph-related interaction cases. One layout test timed out
      during browser context setup and passed on retry. The repository-wide bundle-size check
      still reports the pre-existing core + scatter and basic overruns from BW-08.

      Graph drag follow-up (2026-12-13): when a drag patches a small set of edges, hover keeps
      the existing grid and checks the moved links against their current geometry. The grid falls
      back to a rebuild after more than 128 changed links. Tests found moved links beyond the old
      bounds and confirmed that their old positions no longer pick. In a synthetic 25,000-link
      test with 50 edits per run, median grid work fell from 8–17 ms to under 0.01 ms across
      three runs. This measures the grid query and preparation, separate from drawing latency.
      Scoped verification passed 515 tests and the visual run passed 41 comparisons with two
      skips. Chromium passed 79 interaction cases in the broad run. The worker responsiveness
      case timed out there and passed on its own with the same latency assertions. All 67 size
      gates and the API checks passed. Core plus graph is 223.71 kB against its 242 kB limit.

      Local validation (2026-10-12): all 9,070 tests in 648 files pass with every coverage
      gate. The runtime-scoped 1,262-test run passes all per-module gates (99.22% lines,
      98.47% functions, 95.08% branches, 98.09% statements). Twelve Chromium checks cover
      worker/fallback first draw, hydrated-tree queries after relayout, PNG parity, retained
      source buffers, existing polar gestures and debug output; the sector/hole visual baseline
      passes. All 22 package typechecks, tooling checks, 16 builds, 21 API reports, package lint,
      config usage, ESLint, formatting, architecture and size gates pass. The API reports
      record the new experimental stage field. Full initial ESM is 527.345/545 kB and still
      passes C9's 528.65 kB headroom gate; no budget was raised. The IIFE is 698.77/699 kB.

      Geo preparation verification (2026-10-12): all 9,074 tests in 649 files pass with every
      coverage gate. Four Chromium preparation checks cover orthographic worker/fallback,
      lazy Mollweide and URL-loaded GeoJSON locations, inspecting the tree before hover and
      comparing native/worker PNG exports. All 87 existing geo gesture, keyboard, export and
      context-recovery checks also pass. All 22 forced package typechecks, tooling checks,
      16 builds, 21 API reports, package lint, ESLint, formatting and size gates pass.
      Core + geo is 212.679/213 kB; full ESM remains 527.345 kB with no budget increase.

      Graph node preparation verification (2026-10-12): all 9,083 tests in 651 files pass
      with every coverage gate. Native nearest/rectangle/polygon queries match prepared trees
      with finite hidden-node coordinates. Real-thread tests retain inputs, share one connection
      with layouts, cancel copying and recover after a worker crash transfers the private buffers.
      The 43 distinct Chromium checks cover node readiness/restyle/export, pending tree layout,
      a production client prewarmed through its public entry, packaged strict CSP, layout progress,
      dragging, selection and keyboard navigation. Two gesture checks interrupted by Vite page
      reloads pass on isolated rerun; the traces show the reloads. All 22 forced typechecks,
      tooling checks, 16 builds, 21 API reports, package lint, ESLint, formatting and size gates pass.
      Core + graph is 240.998/241 kB and full ESM remains 527.345 kB. The standalone graph worker
      grows 29.81 → 34.611 kB for the spatial task; its 35 kB budget has a measured ledger cause.
      The shared spatial/calc helper chunk is also gated separately at 5.812/6 kB; the
      graph-layout client/bundling chunk is 7.585/9 kB.
      Initial budgets and C9's full-bundle working-room gate remain unchanged.

- [x] Port the graph layout worker to the shared host. Its existing public API, layouts and
      progress protocol remain available; Node worker-thread tests and browser byte comparisons
      still match main-thread results. The algorithm-specific handler stays in the graph package.
- [ ] Decide the `config.worker` default when the remaining algorithms are migrated and measured.
- [x] Bundler trials: Vite, webpack, Next, and the IIFE build. Packed-package fixtures now
      cover Vite 8.3.0, webpack 5.111.1 and Next 16.4.0 with both Webpack and default Turbopack;
      the prior IIFE worker trials remain verified. Fixtures install all 16 tarballs outside
      the workspace, build production clients and run in Chromium/SwiftShader. Eight chart
      families compare native/worker PNG exports: scatter, both 2D histograms, raw contour,
      isosurface, both volume modes and streamtube. Graph force compares position bytes.
      Every original input buffer remains attached and unchanged; all seven task kinds return
      real worker `done` responses without fallback warnings. Four distinct packaged worker
      URLs load successfully. The Vite smoke/worker tests share one build to avoid concurrent
      output deletion; ordinary smoke rendering does not start the worker probe. React 19.3.0
      and bundler dependencies are pinned in the lockfile for reproducible/offline fixtures.
      All ten package-consumer tests pass with two workers, including Node ESM/CommonJS,
      both TypeScript resolution modes and script-tag rendering. The four trial reports are
      attached as JSON artifacts and recorded in
      `docs/perf/bundler-worker-trials-2026-10-12.json`. This validates packaging/bundling, not the outstanding
      first-draw latency gate or the worker-default decision.
- [ ] Accept or reject ADR-011 on measured wins.

Async-boundary validation (2026-10-11): all 8,567 unit tests in 600 files pass; the runtime
coverage run passes 1,094 tests in 112 files, with every pipeline module above its four 90%
thresholds (the promise driver is 100% on all four). All 22 package typechecks, tooling
checks, 16 package builds and 17 regenerated API reports pass. The reports intentionally
record the promise-returning contract, optional abort signal and narrower synchronous module
type. All 190 runtime TypeScript files remain below 800 lines (largest: `chart.ts`, 736).
All 29 selected Chromium scatter, export and graph keyboard checks pass. ESLint, formatting
and local bundle gates pass; graph3d's async-boundary growth has a ledger entry. CI bundle
calibration remains open in V2-A3. None of these checks proves the worker latency/pixel
acceptance below, which remains unmeasured.

Shared-host and recovery verification (2026-10-11): the full suite passes 8,600 tests in
604 files with four workers. The runtime/worker coverage run passes 1,198 tests in 119 files
and all four per-module 90% gates. All 22 package typechecks, tooling checks, 16 package builds,
18 API reports and package/type-resolution lint pass. Graph's API remains unchanged by the
transport migration. All 21 selected Chromium scatter/export/worker checks pass, including
standalone-worker CSP, cancellation, fallback and byte parity. Every one of the 199 runtime
TypeScript files remains below 800 lines (largest: `chart.ts`, 737). Workflow lint, ESLint,
formatting and local bundle gates pass. An earlier concurrent full run timed out one unchanged
line-LOD property; its standalone rerun and the final full run pass. The generic worker entry
is 2.79 kB against 3 kB; graph's lazy adapter/handler/bundling chunk is 8.76 kB against 9 kB,
with ledger causes. Isosurface/volume/streamtube/binning/contour/index migration and their
latency/pixel acceptance still remain open.

Histogram-worker validation (2026-10-11): all 8,692 unit tests in 609 files pass. Both bin
implementations pass the Plotly-reference cases; aggregation, normalization, shared groups,
axis conversion, cancellation and transfer ownership match. The runtime/graph-worker coverage
run passes 1,201 tests and all runtime per-module gates. Real Node worker threads execute the
packaged standalone worker. Chromium passes packaged-worker CSP and Vite/IIFE pixel equality;
the IIFE files are served verbatim and its optional client is not fetched before worker calc is
requested. All package/tooling typechecks, 16 builds, API reports, lint and local size gates
pass. `docs/perf/histogram-worker-sync-2026-10-11.json` records a paired native-calc check: 1M
samples take 231.61 ms at v1.0 and 233.93 ms here (Node, no rendering or input-latency claim).
A slower generator-draining synchronous prototype was replaced with the native path. Full ESM
is 541.80/542 kB and IIFE 692.98/693 kB locally; worker artifacts have their own gates.
Remaining algorithm migrations, webpack/Next trials, end-to-end latency targets and ADR
acceptance stay open.

Iso/volume worker verification (2026-10-12): all 8,735 unit tests in 613 files pass. Native
and cooperative reference cases cover grid order/direction, caps, slices, spaceframe, fill and
patterns. Real Node threads verify packaged code, transfers, cancellation and fallback. Eight
Chromium pixel/CSP checks pass across stats, isosurfaces, both volume modes and shipped IIFEs.
The large-field probe is opt-in and fails; it is separate from those eight checks. All package
and tooling typechecks, API/package checks, lint and local size gates pass. The 3D lazy algorithm
is 6.12/6.5 kB; a multi-consumer host has its own 2.71/3 kB gate. Standalone worker/client are
14.21/15 and 16.85/18 kB. Full ESM is 542.47/543 kB with a dated ledger. CI calibration stays open.

The representative 256³ probe **fails** its 50 ms gate: latest worst delay is 484 ms
(p95 0.6 ms), over 1.9M triangles and 5.7M vertices in a 4.2 s first draw on SwiftShader.
Data generation is excluded; createChart, copying, worker calc, GPU preparation and settled
drawing are included. Profiling identified and removed main-thread positions, mesh assembly
and a pre-calc colorbar scan, but SDF/WebGL startup and GPU uploads remain. The fixture,
command, delays and profile summary are in `docs/perf/3d-worker-first-draw-2026-10-12.json`.
Timer delay is an input-blocking proxy; there is no hardware/OS-pointer latency claim. This
neither satisfies the acceptance below nor accepts ADR-011. Contour, indices and
renderer/startup work remain open.

Current first-draw recheck (2026-10-12): after CPU-atlas and other B/C changes, the unchanged
256³ acceptance scope still fails: 1,084.4 ms worst timer delay, 0.6 ms p95, 5.02 s settled
first draw, 1,902,088 triangles. Profiling attributes the largest blocks to Three first-use
shader initialization (about 1,109 ms sampled) and GPU buffer creation (about 388 ms);
main-thread mesh assembly is about 4.6 ms. Two async shader-preparation prototypes measured
317.4 and 332 ms worst delay but also fail. Successive unpaired runs can share driver cache
state, so those differences are not attributed causally; the prototypes were removed.
The [recheck audit](../perf/b2-first-draw-recheck-2026-10-12.json) preserves all three reports
and the final prototype profile. The probe now writes its report JSON beside the CPU profile
before attachment and labels the production CPU atlas accurately. GPU upload/preparation and
the complete first-draw gate remain open; no acceptance threshold was relaxed.

**Integrated recheck (2026-12-11, `88e265b`).** Two pinned Chromium/SwiftShader runs exceeded
the 50 ms gate. Worst timer delays were 442.0 and 340.3 ms, with p95 delays of 1.0 and 1.3 ms.
Settled first draw took 9.66 and 9.45 seconds. Both runs produced 1,902,088 triangles.
Three.js buffer creation accounted for about 322 and 259 ms of main-thread CPU samples.
Chart destruction occurred after the timing interval. The software-renderer result leaves
the first-draw gate open.

**Native GPU recheck (2026-12-13, `98304d5a`).** One paired Chromium run per fixture used an
AMD Radeon RX 9070 XT on a busy workstation. A million scatter markers had worst timer delays
of 557.9 ms with worker calc off and 199.4 ms with it on. Settled draw took 1.21 s and 2.21 s.
The 256³ isosurface had worst delays of 3,247.9 ms and 247.2 ms, with settled draw at 5.03 s
and 8.12 s. Each pair produced identical PNG bytes. The timer measures event-loop delay from
`createChart` through the settled frame and excludes input generation. Separate CPU profiles
sampled 318 ms in Three.js buffer creation during the worker isosurface draw and about 140 ms
in first-use shader work during the worker scatter draw. Both worker runs exceeded the 50 ms
target. The worker default and ADR-011 remain open.

**Expanded mesh index upload (2026-12-13).** Worker-prepared, valid expanded meshes draw their
vertices in triangle order and allocate a WebGL index only if depth sorting needs one.
Collapsed triangles still draw through the index. In two interleaved comparisons on the
RX 9070 XT, the 256³ isosurface stopped uploading a 22,825,056-byte index. The PNGs matched
across all four runs. Worst timer delays fell from 307.6 and 278.6 ms to 156.0 and 123.2 ms
on the busy workstation. Chromium passed 24 interaction checks and 21 visual comparisons,
including packaged workers under CSP, picking without an index and opacity changes. The
manual latency probe and the large volume visual were skipped in those suites. The 3D add-on
measured 120,984 bytes against its 121,000-byte budget. The first-draw target is still open.

Prepared-mesh verification (2026-10-12): normals, expanded positions, draw indices, bounds and
centered intensity are assembled in the worker or cooperative fallback through the optional
pure `render/geometry` entry. The renderer validates source identities and normal settings
before adopting the buffers; incompatible restyles use native assembly. Cached intensity is
kept immutable when changing values and reverting. Real-thread transport tests verify alias
identity after transfer. The full coverage run passes 8,744 tests in 614 files and all existing
coverage gates; the new assembly routine has 100% on all four metrics. Ten Chromium pixel/CSP
checks pass, including flat and smooth shading, both volume modes and shipped IIFEs.
All 22 package typechecks, tooling checks, 16 builds, 19 API reports, package lint and local
size gates pass. The pure entry is 1.67/1.8 kB, lazy 3D calc 7.68/8 kB, standalone worker
15.84/16.5 kB and script fallback 18.42/19 kB, with measured ledger causes.

The sampled main-thread mesh build fell from 71.8 to 5.8 ms. This does not close the overall
responsiveness gate: the new cold first draw still has 484 ms worst timer delay. A diagnostic
CPU-SDF run was worse (1,381 ms worst delay); the production text path remains unchanged.
The performance artifact preserves the original result and both follow-up checkpoints.

Streamtube-worker verification (2026-10-12): all 8,800 unit tests in 616 files pass with
coverage, including the existing runtime/render gates. Native and cooperative implementations
run the same streamtube reference cases; complete worker calc matches arrays, norms and bounds
for all six grid orders, ascending/descending axes, date/log/category conversions and starts.
Real worker threads verify private transfers, cancellation, fallback and shared output aliases.
A deterministic handler test cancels inside RK4 and verifies iterator cleanup. Worker routing
tests cover deferred coloraxis lookup, native timing and cancellation during input preparation.
Thirteen Chromium regression checks pass across hosted-worker CSP, native/worker first-draw
and export pixels, and verbatim IIFE add-ons; the manual large-field latency probe is skipped
in that regression run and remains a separate failed acceptance measurement.
All 22 package typechecks, tooling checks, 16 builds, 19 API reports, package lint and local
bundle gates pass. The optional 3D lazy/worker/script gates are 11/20/22.5 kB with measured
ledger causes; full ESM remains 542.69/543 kB. Contour and hover-index migrations, remaining
bundler trials, default-policy measurements and first-draw responsiveness still remain open.

Contour gap-stage checkpoint (2026-10-12): all 8,817 unit tests in 618 files pass with
the existing coverage gates. Native and cooperative gap filling run the same reference cases;
100 randomized grids and a 128² disconnected-gap case match the native values. Real worker
threads preserve input buffers and return matching filled arrays. Trace tests preserve complete
calcdata for masks, smoothing, regions and density contours, including native timing and
cancelled color-extent commits. Eight Chromium checks pass for hosted stats-worker CSP and
Vite/IIFE first-draw/export equality; the five contour-specific checks also pass after trimming
duplicate provider paths. All 22 package typechecks, tooling checks, 16 builds, 19 API reports,
package lint, ESLint, formatting and local size gates pass. Full ESM is 543.00/543 kB locally;
the 2D IIFE is 693.23/694 kB with a measured dispatch-cost ledger entry. This does not complete
contour migration or prove input latency: the remaining stages above and the wider B2
acceptance remain open.

Contour-field verification (2026-10-12): all 8,885 tests in 619 files pass with the existing
coverage gates. Native and cooperative tracing, smoothing, regions, constraints and masks run
the same reference suites. Complete fields match across four coloring modes, gap masks, all
13 constraint operations, nonuniform coordinates and explicit density extents. A deterministic
test cancels inside marching squares and verifies iterator cleanup without field publication.
The packaged worker returns matching complete masked fields while original buffers remain
attached; native byte parity is checked on the filled grid. Eight Chromium checks pass for
hosted-worker CSP and Vite/IIFE first-draw/export equality. All 22 package typechecks, tooling
checks, 16 builds, 19 API reports, package lint, ESLint, formatting and local size gates pass.
Stats lazy/worker/script math is 11.18/11.5, 23.39/24 and 25.98/26.5 kB, with measured ledger
causes. Initial full ESM is 542.90/543 kB and 2D IIFE 693.40/694 kB, with unchanged limits.
At that checkpoint, grid preparation, early value statistics, input-copy responsiveness, hover indices,
remaining bundler trials and the wider first-draw acceptance remain open.

Contour preparation/copy verification (2026-10-12): all 8,897 tests in 620 files pass with
the coverage gates. The shared runtime copier has 100% of all four coverage metrics; buffer
aliases/offsets, dates, sparse arrays, maps, sets, regexes, cycles, shared storage and cancellation
are covered. Stats transfer only completed private copies and retain originals for fallback.
Changing a hosted URL cancels preparation as well as dispatched work; the IIFE bridge passes
the main script's cancellation factory. Native heatmap behavior remains available, while worker
contours skip its gap filling and value statistics. Field results return raw/filled finite counts
and first maximum locations, cached for descriptions without another page-side scan. Colorbars
already read recorded extents; no separate raw-colorbar scan needed migration.

Twenty Chromium checks pass across stats and 3D, including connected-gap contour first draw
and export in Vite and shipped IIFEs. All package/tooling typechecks, 16 builds, 19 API reports,
package lint, ESLint, formatting and local size gates pass. Runtime/worker and the shared host
chunk are 3.32/3.5 and 3.22/3.5 kB; stats lazy/script are 11.56/12 and 26.93/27.5 kB.
Full ESM is 543.27/544 kB, with measured dispatch/cache ledger causes; 2D IIFE remains
693.79/694 kB. At that checkpoint, user-grid/coordinate preparation, hover indices, remaining
bundler/default trials and the first-draw latency acceptance remained open.

Contour grid-preparation verification (2026-10-12): the full 8,936-test suite in 622 files
passes with the coverage gates. After the final transport adjustment, 1,788 core/stats/Sci and
size-policy tests pass. Native/cooperative grid and complete-field parity covers typed/ragged
rows, transpose, column duplicates, category reindexing, log/date axes, monthly/fixed periods,
range-break centers/edges and signed-zero sort stability; 100 randomized grids match. Cancellation
inside preparation closes the iterator without publication. The published worker prepares raw
coordinates and typed rows, transfers private buffers and preserves source ownership. Custom
axis mappings keep their original sliced-fallback context.

Eleven Chromium checks pass for hosted strict-CSP grids and native/worker first-draw/export
pixels in Vite and shipped IIFEs, including connected gaps. All 22 package typechecks, tooling
checks, 16 builds, 19 API reports, package lint, ESLint, formatting and local size gates pass.
Core's built-in mapping identity and the stats peer grid types/helpers are recorded as internal
API additions; Sci's existing interfaces remain unchanged. Lazy/standalone/script stats math is
14.37/15, 26.73/27 and 30.36/31 kB, with measured ledger causes. The 2D IIFE is 694.20/695 kB;
full ESM remains under its unchanged 544 kB limit and 560 kB hard ceiling. These are local
measurements. Hover indices, webpack/Next trials, default-policy measurements, first-draw latency
and ADR acceptance remain open; this checkpoint does not complete B2.

Hover-index foundation (2026-10-12): the optional pure `render/picking` entry now prepares
transferable Flatbush-compatible trees in bounded steps. Finite filtering, Hilbert mapping,
partial quicksort (including long partition scans) and parent packing (including 65k-child
nodes) yield. Packed bytes and nearest/rectangle/radius/lasso query order match the existing
native implementation, including duplicates, gaps and signed zero. `PointIndex` can adopt a
matching immutable tree in constant time; invalidating one reader never mutates ids retained by
another. Native/default lazy construction remains available. A real worker-thread fixture uses
the shared calc protocol, transfers private coordinate copies and returns adoptable buffers;
cancellation inside sorting closes the iterator without publishing a tree. At that checkpoint, production scatter, other trace caches and CPU picking still needed worker
dispatch and stale-result handling before the hover-index migration could be complete.

Verification: all 8,950 tests in 624 files pass with the existing coverage gates, including the
202-file runtime size guard. All 22 package typechecks, tooling checks, 16 builds, 20 API reports,
package lint, ESLint, formatting and local size gates pass. The optional picking entry is
5.10/5.5 kB locally (level-9 gzip); its module closure imports only Flatbush. Constant-time
adoption/ownership checks add about 0.14 kB to scatter/basic/geo entry points, with measured
ledger causes. Full ESM remains 543.98/544 kB and the 2D IIFE 694.34/695 kB with unchanged
limits. These are local checks, not production hover-worker or first-draw latency acceptance.

Scatter preparation verification (2026-10-12): all 8,965 unit tests in 628 files pass with the
coverage gates. The additional stacked/edited/streaming integration test passes alongside the
focused preparation and batch-visibility checks (11 tests). Native tree bytes/summaries match
packaged worker results; a crash after private transfer retries from original coordinates.
Cancellation, URL changes before/during copying, stale coordinate references, malformed results,
style-only reuse, failure recovery and latest-ready handoff are covered.

Fourteen Chromium checks pass across hosted CSP and Vite/IIFE first-draw/export equality,
including 100k scatter metadata and source pixels. Thirteen passed together; the source-scatter
pixel test passed on an isolated rerun (35.8 s) after its earlier 60 s timeout. Its software-GL
image budget is now 120 s, separate from performance acceptance. All 22 package typechecks,
tooling checks, 16 builds, 20 API reports, package lint, ESLint, formatting and local size gates
pass. Basic lazy/standalone/script math is 2.76/3.2, 5.32/6 and 7.98/8.5 kB; initial full ESM is
544.53/545 kB and the 2D IIFE 695.21/696 kB, with measured ledger causes and an unchanged
560 kB hard ceiling. Remaining hover caches, production bundler/default trials and first-draw
latency acceptance keep B2 open. These local checks do not prove hosted CI or input latency.

Acceptance: a 1M-point scatter and a 256³ isosurface keep input latency under 50 ms during first
draw, with identical pixels to the main-thread path.

### V2-B3 — Renderer-neutral public types · P1 · M · ✅ Done (2026-10-12)

At v1.0, ChartThree.renderer and the render-root factory exposed WebGLRenderer directly.
The public driver/factory types now describe operations, and concrete renderer access belongs
to the tagged ThreeWebGLBackend escape hatch. The current backend still uses three.js scenes,
render targets and GLSL; the WebGPU implementation/measurement decision belongs to V2-C10.

- [x] Type the escape hatch against a narrow interface with a discriminated `backend` field.
- [x] Record the TSL port inventory in ADR-009. The dated source count is 21 non-test files
      mentioning ShaderMaterial (including helpers/types), 15 material-bearing implementations
      and 20 material-construction sites including the common factory (19 family paths outside it). Shared shader/pattern/pick
      helpers, volume raymarch, troika text and PMREM/shadows have explicit follow-ups.

Initial type-boundary cleanup (2026-10-12): viewport uniforms now depend on three structural
methods rather than Pick<WebGLRenderer>; capability queries use a small optional capability/
context surface, and presentedCanvas only requires a canvas owner. Existing renderer doubles
and WebGLRenderer instances satisfy these contracts without a runtime adapter. The 105 focused
render tests and render typecheck pass; builds and all 20 API reports match. These are type-only
changes; the central driver, factory and lighting types remained open at that checkpoint.

Renderer handle and picking boundary (2026-10-12): Chart.renderer exposes only backend, canvas,
size, shared status and frame controls; Chart.three carries the three-webgl discriminator and
the concrete escape hatch. GPU ID picking and its router now accept GpuPickRenderer, an explicit
operation interface for state preservation, drawing and asynchronous RGBA8 readback. A test
renderer satisfies it without casting to WebGLRenderer; all 118 picking tests pass. The pass
still uses three.js scenes and render targets, and another backend must implement that pass or
inject a GpuPickerLike. These changes do not implement a second backend. The central factory
and lighting surfaces still named WebGLRenderer at that checkpoint. All 22 package typechecks,
16 package builds, 20 API-report checks, package/type-resolution lint, ESLint and formatting pass.

The final driver boundary uses an explicit RendererDriver/RendererParameters factory contract.
RenderRoot.renderer is the driver; native access is RenderRoot.three, tagged three-webgl.
Chart.three retains its native renderer and carries the same discriminator. PMREM/shadow lighting
accepts ThreeWebGLBackend explicitly; scene updates compare native renderer identity so fresh
wrapper objects do not regenerate environments. A structural custom driver draws a root without
casting to WebGLRenderer and rejects unavailable native access. Tests cover that boundary and
retain rendering, shared-context cleanup and state preservation checks. The architecture gate
parses every API report and rejects class/parameter types in untagged public declarations,
including aliases, inheritance and constructor types. B3 still does not implement WebGPU.

Final verification (2026-10-12): all 8,973 tests in 629 files pass with every configured coverage
gate, including the runtime's per-module 90% checks and the API-boundary architecture test.
All 22 package typechecks, tooling checks, 16 package builds, ESLint and repository formatting
pass. The 13 selected Chromium export, mesh-picking and context-restoration checks pass: 12
passed together; destruction after restore timed out at chart readiness under the concurrent
coverage run, then passed in 26.2 seconds alone without changing the test or implementation. All 20 API
reports match and package/type-resolution lint passes. Local bundle gates pass without budget
changes (full ESM 544.69/545 kB, scatter 159.93/160 kB); V2-A3 CI calibration remains open.

Acceptance: `api-reports/` names `WebGLRenderer` only behind a backend-narrowed type.

### V2-B4 — Scale registry: symlog and custom scales · P1 · M · ✅ Done (2026-10-12)

At v1.0, axis types were a closed switch and GPU transforms were affine per axis. Registered
numeric mappings now convert data into the same linear coordinate space before GPU upload;
zoom and pan continue to change only the affine transform.

- [x] A scale registration contract with forward, inverse, ticks and a GPU linearisation hook.
      `scales.register(NumericScaleModule)` accepts a unique lowercase name and returns a
      disposer. Mappings are captured and frozen; existing scales retain them after disposal.
      The optional `linearize` hook prepares whole private numeric columns for GPU upload and
      must match the scalar mapping. It is a bulk preparation hook, not a shader snippet.
- [x] Ship `symlog`, `sqrt` and `logit` on it; keep log and date on the fast path.
      Symlog uses signed log1p with threshold 1; sqrt is sign-preserving; logit accepts the open
      probability interval and keeps inverse results representable inside it. Native log/date
      mappings and typed-array paths remain in place. Cartesian, scene, radial and splom
      schemas accept registered names; generated input types include the new built-ins.
- [x] `geometric mean` category aggregation (`core/src/scales/category-values.ts`).
      Both order directions use compensated log-space aggregation. Zero means zero; any
      negative value or no finite values puts the category last. Ties retain trace order.
      Numerical and pipeline tests cover extreme magnitudes, multiple traces and streaming.

Registered numeric ranges and ticks use data units. Range-break intervals are transformed
before compression, including both endpoints of `values`/`dvalue` spans. Scalar/bulk mapping,
inverse ranges, hover formatting and derived raw scales retain the captured definition.
Definitions changed in the registry invalidate the runtime scale cache on the next update.

Verification: all 8,990 tests in 632 files pass with every configured coverage gate; 2,304
core/runtime/scatter tests pass in the focused core-coverage run, and 178 scene/polar/splom tests
pass separately. All 22 package typechecks, tooling checks, 16 package builds, 20 API reports,
package/type-resolution lint, ESLint and formatting pass. A Chromium test registers a cubic
third-party scale and verifies GPU coordinates, masked gaps, data-unit hover, fixed and wheel
zoom ranges, and PNG export within 0.1% of the live canvas pixels. The scale docs describe the
contract, domain choices and lifecycle.

Local bundle gates pass with measured ledger entries for the registry/tick/break factory
paths: scatter 161.09/161.5 kB, full ESM 546.23/547 kB, 2D IIFE 696.89/698 kB. The shared
factory also grows packaged worker/client closures; a native-only factory split remains a C9
optimization. The 560 kB full ESM ceiling is unchanged, and V2-A3 hosted CI calibration is open.

Acceptance: a third-party scale works with zoom, hover, range breaks and export.

### V2-B5 — Subplot registry; `makeSubplots` for every kind · P0 · M · ✅ Done (2026-10-12)

At v1.0, makeSubplots rejected scene, polar and geo cells despite those renderers already
existing. Grid placement now looks up captured metadata in the pure `subplots` registry.
Rendering modules remain separate; geo rendering still requires its opt-in package.

- [x] Replace the hard-coded `UNSUPPORTED` table with a lookup in the subplot registry.
      The registry defines cartesian, domain and named-container placement, rejects duplicates
      and invalid/reserved keys, and returns an idempotent disposer for plugins. Built-in
      placement metadata covers xy, domain, scene, polar and geo without renderer imports.
- [x] `scene`, `polar`, `geo` specs place domains correctly; `ternary`, `smith`, `map` light up
      when their packages register (V2-E3–E5). Named containers are numbered independently;
      `place` sets the appropriate scene/subplot/geo attribute. Existing grids retain their
      captured placement after unregistration. Tests register and place all three future kinds;
      this supplies geometry, not their future rendering implementations.
- [x] Examples and visual baselines for mixed grids: `layout/mixed-subplots` reproduces the
      families and values of [Plotly's documented mixed grid](https://plotly.com/python/subplots/#subplots-types);
      `geo/make-subplots` adds two independent maps next to a cartesian panel. Both baselines
      were rendered and visually inspected.

Verification: 1,133 core/Express tests in 65 files pass with core's four 90% coverage gates;
45 direct subplot tests cover numbering, references, spans, cartesian sharing, secondary axes,
padding, domains, validation and plugin lifetime. All 22 package typechecks, tooling checks,
16 package builds, 20 API reports, package/type-resolution lint, ESLint and formatting pass.
Four Chromium visual checks pass without baseline update: both new fixtures and the existing
makeSubplots/shared-grid fixtures. Existing axes retain their sharing and numbering semantics.
The final 67 subplot/Express/architecture/budget tests pass. Local bundle gates pass without
budget changes (full ESM 546.61/547 kB, scatter 161.38/161.5 kB, 2D IIFE 697.25/698 kB);
V2-A3 hosted CI calibration stays open.

Acceptance: Plotly's "mixed subplots" documentation example renders unchanged (same families,
trace values and grid geometry; Holochart's rendering style is retained).

### V2-B6 — Hover and selection queries beyond x/y · P1 · M · ✅ Done (2026-10-12)

Evidence: `HoverQuery.mode` is `'closest' | 'x' | 'y'` and `SelectionQuery` is a rect or lasso in
x/y (`packages/runtime/src/contracts/interaction.ts`). Ternary, Smith, carpet and tile maps
each need another coordinate space.

- [x] Carry a subplot-defined coordinate frame through both queries.
- [x] Retrofit polar and geo, which work around it today.

Acceptance: a new subplot kind implements hover and selection without touching runtime.

Implementation (2026-10-12): `TraceModule.coordinateFrame` supplies a live subplot mapping
with named dimensions and container-pixel projection/inverse methods. Hover receives the
frame and ephemeral named coordinates; an unavailable inverse leaves screen-space hit tests
available. Selection keeps its exact screen gesture and routes traces by frame identity.
`coordinateSelectionContains` projects candidates against that gesture rather than approximating
nonlinear or wrapped ranges with a coordinate box.

Polar and geo traces consume the frame queries, with the existing spatial indexes narrowing
scatter candidates. Geo frames cover projected maps and the orthographic globe surface;
raised choropleth regions retain their GPU hit tests. Existing hand-built queries remain usable.
A three-coordinate test plugin with a custom `panel` attribute exercises hover, box and lasso
through the chart pipeline without a runtime family branch. Real laid-out polar and geo
fixtures check roundtrips, live view changes, clipping and selection.

Verification: the full 9,007-test unit run in 637 files passes with all coverage gates.
The final selection trim passes 1,462 affected runtime, architecture and trace tests in 140 files,
including all runtime per-module gates. All 22 package typechecks (also checked with cache bypass),
tooling typechecks, 16 package builds, 20 API reports, package lint, ESLint and formatting pass.
Eleven Chromium checks cover polar/geo hover and selection, independent subplots and globe GPU
picking/occlusion; the three selection checks pass again after the trim. The 800-line guard holds.

Local bundle gates pass with named ledger entries for the synchronous frame hook and query
geometry: full ESM 547.33/548 kB, scatter 161.70/162, basic 255.02/255.5, geo 212.15/212.5,
graph 240.27/240.5 and 2D IIFE 697.97/698. The 560 kB ceiling is unchanged. Shared lasso
construction and projected-position indexes avoid duplicate selection work; native cartesian
selection creates no extra screen region. V2-A3 hosted calibration and C9 bundle strategy stay open.

### V2-B7 — Declared-but-dead config: wire it or remove it · P0 · S · ✅ Done (2026-10-12)

Evidence (grep of `packages/*/src`, excluding schema, generated and test files):
`config.textRenderer` has no reader; `config.debug` reaches only core's `planUpdate` option
(`core/src/edit/plan.ts:42, 133`), which runtime never sets; six `config.edits` flags
(`annotationText`, `axisTitleText`, `colorbarPosition`, `colorbarTitleText`, `legendPosition`,
`legendText`) have no reader; `hoverRenderer` has one value. `frame.redraw`, error-bar
`traceref` and bar `cliponaxis: false` are accepted and ignored.

- [x] Wire `config.debug` to plan and timing logs.
- [x] Remove `textRenderer` or implement it; the `edits` flags are V2-F1; `worker` is V2-B2.
- [x] A schema lint that fails when a config attribute has no reader and no "compatibility only" note.

Acceptance: every config attribute either changes behaviour or says in its description that it
does not.

Implementation (2026-10-12): `config.debug` reaches the core attribute planner and a lazy
pipeline logger with batched plans, phase durations and complete/failed/aborted outcomes.
Durations include asynchronous calc waits, excluding the logger load, text/font settling and
GPU rendering. Superseding the diagnostic import participates in the existing calc cancellation
protocol, preserving latest-update readiness and preventing stale passes from mounting.

`textRenderer` is removed from the schema and generated types; supplying it warns or rejects in
strict mode. The fixed `hoverRenderer`, `displaylogo` and seven unimplemented edit flags
(including `titleText`) explicitly describe their no-effect compatibility behavior. `editable`
describes only the supported annotation-position/tail and shape operations. Worker descriptions
now list supported algorithms rather than claiming graph-only support.

`pnpm lint:config`, also in CI, walks every config schema leaf and requires reviewed executable
consumer witnesses or an explicit compatibility-only no-effect description. AST checks ignore
comments, types, string mentions and write-only accesses; dynamic annotation keys need both
implementation and literal call-site witnesses. New unread fields, missing consumers, obsolete
witnesses and contradictions between implementation and no-effect descriptions fail the guard.
The existing non-config compatibility descriptions are also clarified for `frame.redraw`,
error-bar trace references and `bar.cliponaxis: false`.

Verification: all 9,018 unit tests in 639 files pass with every coverage gate; runtime coverage
is 99.36% lines, 98.71% functions, 95.35% branches and 98.24% statements. The targeted runtime
run passes 1,272 tests, and the final schema/description recheck passes 60 tests. All 22 package
typechecks (cache bypassed), tooling typechecks, 16 builds, 20 API reports, package lint, ESLint,
formatting, config-usage and size-policy checks pass. Chromium confirms the diagnostic module
loads only after enabling debug, emits plans/timings, and stays quiet after disabling it.
The runtime 800-line guard still holds.

Local sizes: diagnostics 0.403/0.6 kB as an optional ESM chunk; scatter 161.90/162 and full
ESM 547.51/548 kB with unchanged initial budgets and 560 kB ceiling. The self-contained IIFE
inlines the logger and is 698.45/699 kB, with a named ledger entry. Hosted CI calibration and
C9 script strategy remain open.

### V2-B8 — Freeze the plugin API · P0 · L

Evidence: 51 `ae-forgotten-export` warnings in the engine reports and 135 more across the trace
packages; 123 internal types leak through public signatures, `stripInternal` is off and the
declaration build is not reproducible (B:445-456). ADR-029 lists eight experimental contract
additions that S3.5 must "keep or replace". All three `apps/docs/extending/*` pages are stubs.

- [ ] Land V2-B2, B4, B5 and B6 first.
- [ ] Promote `TraceModule`, `ComponentModule`, subplot, scale and lifecycle contracts to
      `@public`; resolve every forgotten export; add `/internal` subpaths.
- [ ] Import-boundary lint; reproducible declarations; `stripInternal` on.
- [ ] Three example plugins (a trace, a component and a scale), each in a fixture outside the
      workspace that installs only the packed tarballs.
- [ ] Write the three extending pages (V2-I3).

Acceptance: the example plugins build against packed tarballs with no `@experimental` import.

---

## Track C: scale and rendering

| ID     | Item                                            | Pri | Size | Prior ID          |
| ------ | ----------------------------------------------- | --- | ---- | ----------------- |
| V2-C1  | Performance harness with budgets in CI          | P0  | M    | S3.8, E16.1       |
| V2-C2  | Meet or restate the missed first-draw targets   | P1  | M    | S2.16             |
| V2-C3  | Marker density aggregation and GPU 2D binning   | P1  | L    | E16.10            |
| V2-C4  | Precision split for extreme zoom on long series | P1  | M    | E16.4             |
| V2-C5  | Incremental append beyond `scatter`             | P1  | M    | —                 |
| V2-C6  | 3D performance and clipping                     | P1  | L    | E14.11            |
| V2-C7  | Order-independent transparency                  | P1  | M    | B:929             |
| V2-C8  | Memory, leaks and the context budget            | P0  | M    | S2.1, S2.6, E16.6 |
| V2-C9  | Bundle strategy for v2 growth                   | P0  | M    | ADR-015, ADR-026  |
| V2-C10 | WebGPU backend                                  | P2  | XL   | E16.8             |
| V2-C11 | OffscreenCanvas rendering                       | P2  | L    | E16.7             |

### V2-C1 — Performance harness with budgets in CI · P0 · M · In progress (2026-10-11)

At `v1.0`, the CI `bench` job was disabled and exited with a TODO.
`pnpm bench:gpu` is local-only, every published number comes from one M1 Max, and the last report
was taken on a loaded machine (`docs/perf/gpu-benchmarks.md`).

- [ ] A scheduled job on a GPU runner, plus a CPU-only SwiftShader subset per PR for calc and
      layout timings. The CPU subset and weekly/manual hardware workflow are implemented.
      The GitHub runner inventory returned zero self-hosted runners (2026-10-11): provisioning a
      trusted runner, setting `PERF_GPU_RUNNER_LABELS` and enabling `ENABLE_GPU_BENCHMARKS`
      remain external steps. Hardware measurements are kept separate from SwiftShader.
- [x] Budgets in a ledger file, with the same "name the cause" rule as bundle size.
      `tools/bench/src/ci/policy.ts` adopts 10% regression budgets for scatter calc (100k/1M),
      2D histogram calc (100k), 1M-point pan and cartesian layout. Relaxations require a dated,
      chained ledger entry with a measured cause. Median comparisons reject incomplete reports
      and mismatched machine/browser identities. At or above 10%, increases of at least 1 ms
      fail; smaller increases are flagged in the report rather than hidden by timer noise.
- [x] PR comment with deltas; history kept as an artifact. The workflow checks out the PR base,
      installs its own dependencies and uses an identical harness for both checkouts on one
      hosted runner. It uploads both reports for 90 days, writes the job summary and updates
      one comment on same-repository PRs; fork runs retain the artifact and summary without
      write access. Workflow syntax passes `actionlint`. These changes remain local until pushed.
- [x] Measure the same hardware subset by hand on a non-Apple discrete GPU and an integrated
      GPU. Both local runs completed on 2026-12-13.

Local validation: `docs/perf/ci-benchmarks.md` links the paired v1.0/working-tree trial (7 samples
per case, same M1 Max and SwiftShader). The base fixture installed its own dependencies and
used the same harness; pan is 0.30 ms in both runs, while two sub-millisecond rises are flagged.
Policy tests cover an exact 10% failing regression, noise-floor flags, invalid reports and the
ledger. This verifies the local paired SwiftShader path. Hosted CI remains unverified.

On 2026-12-13, `pnpm bench:gpu` ran `_dev/startup-heatmap`, `heatmap/large` and
`_dev/markers-1m` once on each GPU in the same Linux desktop. Chromium 159 confirmed each
hardware renderer through ANGLE. Mesa's PCI-device selector chose the GPU for each run.
[Mesa device selection](https://docs.mesa3d.org/envvars.html#envvar-DRI_PRIME)

| GPU                    | 4,096² heatmap pan / zoom | 1M markers pan |
| ---------------------- | ------------------------: | -------------: |
| Radeon RX 9070 XT      |           60.0 / 60.0 fps |       60.0 fps |
| Radeon 610M integrated |           60.0 / 60.0 fps |       10.1 fps |

The host was busy. Raw reports remain in the local check directory. Hosted hardware runs
still require a trusted runner and the workflow variables above.

Acceptance: a PR that slows 1M-point pan by 10% fails or is flagged before merge.

### V2-C2 — Meet or restate the missed first-draw targets · P1 · M · In progress (2026-10-12)

Evidence: heatmap 4096² first draw 425 ms against 100 ms, called "not reachable as written"
because an empty chart takes 135–170 ms (B:522-532); surface 1024² 262 ms against 50 ms with no
follow-up; solid lines 2.1–2.6× `Line2` against 2×.

- [x] Profile empty-chart startup; it bounds every other first-draw number. Five interleaved
      fresh-browser runs plus separate saved CPU profiles give 120–121 ms median empty startup
      and 140–150 ms tiny heatmap/surface startup on M1 Max. Load and full sample ranges are recorded.
- [x] Heatmap and surface: upload paths, texture formats, deferred colorscale. Both already use
      single-channel float32 textures and separate colorscale resources. Numeric typed-matrix
      axis detection now avoids flattening a million values before sampling, and grid summaries
      accumulate rows and extrema in locals while preserving finite filtering and tie order.
      Surface first draw falls 269.4 → 185.1 ms; heatmap 341.5 → 316.8 ms in the recorded batches.
- [x] Restate any target that cannot be met, with the measurement that shows why. Grid targets
      now count additional wall time over matching tiny-trace startup, while retaining absolute
      totals. Surface is 35.4/50 ms added (met locally); heatmap is 171.7/100 ms (unmet).
      Missing or incompatible baselines yield an unmeasured target, not a pass.

The [dated C2 audit](../perf/c2-first-draw-2026-10-12.md) retains raw before/after samples,
profiles, old absolute-target results and the revised definitions. The complete historical GPU
report carries the dated note without changing its samples. The isolated line runner measures
solid at 2.56× `Line2` (original 2× target still unmet) and dashed at 2.67× (3× met).
Heatmap added latency and solid-line GPU cost remain open performance work; idle-machine
calibration remains necessary. This audit does not mark those misses as passes.

Verification: all 9,090 tests in 652 files pass with every coverage gate. All 22 forced package
typechecks, tooling checks, 16 builds and 21 API reports pass. The only refreshed API-report
lines are hashed declaration filenames in existing warnings; public signatures are unchanged.
Twenty-eight heatmap/surface visual checks pass (four explicitly skipped performance examples),
and five worker/fallback/packaged-client/CSP checks verify the graph's new lazy boundary.
Package lint, ESLint, formatting and size gates pass. Moving worker-only graph orchestration
into the existing lazy client keeps core + graph at 240.925/241 kB despite the core optimization.
Full initial ESM is 527.396/545 kB and passes C9's 528.65 kB working-room gate; no budget was raised.

Exact calc-statistics follow-up (2026-10-12): the experimental optional grid-summary hint
reuses calc's finite count and first minimum/maximum indices. Complete finite grids retain exact
row-major sums while avoiding redundant per-cell validity, count and extrema work; gaps and
missing or structurally invalid hints retain the original scan. Older worker statistics without
a minimum index omit the hint. Profiled summary self time falls 83.3 → 35.0 ms. A further five
interleaved rounds measure 310.6 ms total and 157.6 ms above the tiny-trace baseline, still over
100 ms. Machine load was higher, so the total improvement is small and noisy; the raw samples
and separate profiles are retained in the dated audit. No accessible content is sampled.

Follow-up verification: 9,093 tests in 652 files pass with all coverage gates; the final
ordinary-row flattening and scan-counter cleanup passes 402 focused tests with changed-algorithm
coverage (99.0% lines). Ten heatmap visual checks and three summary/accessibility browser checks
pass; two heatmap performance/interaction examples are explicitly excluded from the visual matrix.
Full ESM is 527.462/545 kB with its unchanged 528.65 kB working-room gate. The script is
699.005/699.25 kB; a measured ledger records the 0.195 kB summary growth after code-size cleanup.
The ordinary-row axis-type fallback now avoids spreading 200,000 values into call arguments.
Final package/tooling typechecks, 16 builds, 21 API reports, package lint, ESLint and formatting pass.

Acceptance: every target in `gpu-benchmarks.md` is met or carries a dated note.

### V2-C3 — Marker density aggregation and GPU 2D binning · P1 · L

Evidence: lines have M4 level of detail (`traces-basic/src/scatter/line-lod.ts`); markers have
nothing (`plan.md:1498`, `marker.aggregate` open). `histogram2d` defers GPU aggregation above 1M
samples (`traces-stats/src/histogram2d/index.ts:8`).

- [ ] `marker.aggregate`: density texture when points per pixel pass a threshold, points when
      zoomed in, with correct hover and selection in both states.
- [ ] GPU binning for `histogram2d` and `histogram2dcontour`.

Acceptance: a 10M-point scatter pans at 50 fps or better and its hover returns real points.

**Status (2026-12-13).** V3-S1 tracks the scatter implementation. Closest hover on 2D pixel
density now reports counts for unpaged views, and clicking a bin with up to 32,768 samples
selects its rows. Paged hover reads the count from the GPU. Box and lasso report selected
pixel counts for both unpaged and paged density. Clicking a paged bin now reports its count
through the same `selected.bins` payload. Reference-device performance checks and GPU binning
for the two histogram traces remain open.

### V2-C4 — Precision split for extreme zoom on long series · P1 · M

Evidence: "A hi/lo split for extreme zoom of very long series is deferred (E16.4, P2)"
(`packages/render/src/precision.ts:9`).

- [ ] Hi/lo attribute pairs for line and marker primitives, switched on by data extent.
- [ ] Property tests at nanosecond-resolution date axes.

Acceptance: a year of millisecond data zoomed to one second shows no vertex jitter.

### V2-C5 — Incremental append beyond `scatter` · P1 · M

Evidence: `calcAppend` and `extremesAppend` exist in the contract
(`runtime/src/contracts.ts:379-391`) and only `scatter` implements them. `extendTraces` on
`candlestick`, `ohlc`, `bar` and `heatmap` recalculates everything. Decimated splines are "not
supported incrementally" (`scatter/line-stream.ts:437`).

- [ ] `calcAppend` for `candlestick`, `ohlc`, `bar`, `heatmap` (row append) and `scatter3d`.
- [ ] A streaming example per trace and a benchmark in V2-C1.

Acceptance: appending one bar to a 100k-candle chart costs under 2 ms.

Streaming writer status (2026-12-12): V3-S2 added independent x and y range following and
on-demand accessible summary refresh. These writer features apply to traces that already
support `extendTraces`. The per-trace incremental calc work and candle-chart latency target
remain here.

Price append progress (2026-10-12): candlestick/OHLC end appends convert added rows only
and reuse spare price/direction/drawn-index buffers. Direction carries the last drawn close;
old calc views remain unchanged. Prepend, trimming, periods, category axes and unaligned columns
use full calc. Exact spacing still scans retained positions, and extremes/cross-trace/geometry
updates still use their full paths. Randomized reference tests and six repeated canvas pixel
comparisons against full `react()` pass, with reuse asserted. The 168 focused finance/runtime
tests, finance/examples/tests typechecks and lint pass.

The [price audit](../perf/c5-price-append-2026-10-12.json) records a calc-only 100k-candle
probe, explicitly excluding other chart stages. It does not satisfy the chart's 2 ms acceptance.
The first-use streaming boundary now removes that main-script overage: ordinary price calc
stays synchronous, the first append may await the math chunk, and warm appends stay synchronous.
The experimental `PriceModule` type describes that narrower change without widening ordinary
`calc()` or the global `SyncTraceModule` contract. Concurrent native imports share loading;
cancelled work skips buffer mutation, and the loader does not retain a rejected promise.
The ESM math chunk measures about 1.00 kB (1.1 kB gate); the classic-script companion is
3.64 kB (3.9 kB gate). Finance/basic/stats companion URLs share the font loader's captured
script URL and inline-script fallback. Main IIFE is 699,995/700,000 bytes; no existing cap rises.

Boundary verification: all 9,200 unit tests in 678 files pass with all coverage gates; loader
and direction helpers each have 100% coverage in all four metrics. All 22 package typechecks,
tooling typechecks, 16 builds, 22 API reports and size gates pass. Six repeated price canvas
comparisons, three script loading/cancellation cases, thirteen existing script checks and five
worker-companion pixel comparisons pass. The updated calc-only 100k probe has a 0.98 ms median
and 1.25 ms p95 over 50 warm appends, with a 4.21 ms first call including math loading. This
still excludes the full chart pipeline. Incremental rendering/extremes, full chart benchmarking
and the other C5 traces remain required; the C5 checkboxes stay open.

Raw-range follow-up (2026-10-12): the first end append scans the previous calc's unpadded
x/low/high ranges; subsequent appends extend them from the added rows only. Current slot
padding is applied when autorange reads the cache, including after cross-trace changes.
The cache stores numbers without retaining earlier calcs, and its instance is passed to the
optional math so classic-script and ESM paths share the right state. Ordinary calc extrema
remain uncached. Reference tests cover missing bars' valid prices, changed spacing/padding,
all-missing data, large origins and preservation of prior ranges.

The C1/C5 `pnpm bench:prices` probe measures the complete `extendTraces()` call through chart
readiness, records first/warm samples and machine identity, and disables debug timings by
default. Native M1 Max measurements with 100k prices and the range slider disabled give warm
medians of 83.8 ms for fixed-axis candlestick, 83.0 ms with autorange, and 117.7 ms for OHLC.
Diagnostic runs identify trace-view rebuilding as the dominant cost; the sequential before/
after records are not a paired regression verdict. The full-chart 2 ms acceptance is unmet.
Retained geometry/style buffers and partial GPU uploads are the next required work.

All 9,202 unit tests in 678 files pass with the coverage gates. All 22 package typechecks,
tooling checks, 22 API reports, builds, lint, formatting and size gates pass. Twelve repeated
fixed/auto-axis canvas comparisons, sixteen script checks and five worker-companion pixel
comparisons pass. Main IIFE is 699,998/700,000 bytes; existing caps are unchanged. The
[price audit](../perf/c5-price-append-2026-10-12.json) keeps raw timings and verification logs.

### V2-C6 — 3D performance and clipping · P1 · L · In progress (2026-10-12)

Evidence: E14.11 (frustum culling, LOD, pixel-ratio drop while orbiting) is open
(`plan.md:1453-1456`). Surface, isosurface and volume already clipped; the remaining traces
needed the axis-box boundary described in `traces-3d/src/scene/index.ts`.

- [x] Axis-box clipping for `scatter3d`, `mesh3d`, `cone`, `streamtube` and `bar3d`
      (local Chromium verification).
- [ ] Culling and mesh LOD during camera motion.
- [x] Adaptive pixel ratio during camera motion with idle restoration (local Chromium).
- [x] GPU picking for native `Points`, `Line`, `LineSegments` and `LineLoop` objects
      (local Chromium verification; custom shader silhouettes require a pick adapter).

Axis-box follow-up (2026-10-12): mesh3d, cone, streamtube and bar3d now clip visible and
GPU-pick fragments to the scene's linear axis bounds. Range-only updates refresh the uniforms;
reversed axes normalize their bounds, and cones/bars subtract their float64 RTC origin before
the bounds reach the GPU. Enabling/disabling clipping recompiles only when the define changes,
and changing bounds does not re-upload instance positions. The shared helper lives under
`scene/clip.ts`; the original surface helper import remains available.

Bar3d's Three-material adapter now clips at the instanced position, rather than the unit-box
template. Mesh hover-contour segments also intersect the box in float64, preserving NaN gaps.
Five browser cases verify visible fragments and hover/pick rejection outside the box, then
repeat after axis reversal and at a `1e12` coordinate origin, including Three standard bars.
The [clipping audit](../perf/c6-mesh-clipping-2026-10-12.json) records the checks.

Verification: all 9,162 unit tests in 669 files pass with the existing coverage gates; both
new helpers have 100% coverage in all four metrics. Eighteen Chromium interaction checks and
26 existing visual baselines pass without updates. All 22 package typechecks, example/test
typechecks, 16 builds, 21 API reports, lint, formatting and bundle gates pass. Full initial ESM
is 528.49/528.65 kB at the working-room gate; the IIFE remains 699.05/700 kB and the 3D add-on
is 113.47/115 kB. No budgets are raised.

Scatter3d's sprites, spheres, screen/tube/ribbon lines, error bars, text, fill and projections
still need clipping. At this checkpoint, shadow-depth clipping was also unverified. The clipping checkbox remains
open until those paths are covered; culling, LOD, adaptive pixel ratio, generic Points/Line GPU
picking and the integrated-GPU frame-rate criterion remain open.

Shadow-pass follow-up (2026-10-12): clipped mesh shadow casters now use owned directional-depth
and point-light-distance materials sharing the visible pass's RTC-relative bounds. They are
created only for clipped casters, reused across range and material updates, and retired when
clipping/casting is disabled or the mesh is disposed. Cleanup still releases the other pass
and mesh resources if a disposer listener throws. Caller-supplied/replacement shadow materials
are preserved and remain the caller's responsibility, including their clipping behavior.

Four Chromium cases compare flat/standard meshes under directional/point lights with an
independently trimmed caster, at ordinary and `1e12` origins. The old behavior is reproduced
by clipping only the visible pass: 25,872–34,123 pixels differ from the reference. Corrected
frames differ by 209 pixels at the cut/rasterized boundaries, within the fixed 500-pixel
comparison limit (channel difference greater than eight, on a 500 × 500 frame). The
[shadow audit](../perf/c6-shadow-clipping-2026-10-12.json) retains all eight comparisons.

Verification: all 9,167 unit tests in 670 files pass with every coverage gate; shadow ownership
has 100% coverage in all four metrics. Nine source clipping checks, nine script-tag checks,
three unchanged lighting baselines, and dedicated/shared lit-scene leak checks pass. All 22
package typechecks, example/test/tooling checks, 16 builds, lint, formatting and size gates pass.
Public API signatures are unchanged; one report refreshes only hashed declaration filenames
in its existing warnings, and all 21 reports then match. The 3D add-on owns the shadow helper
and a stateless disposer copy; its Three classes come from the main script's internal bridge.
Full initial ESM is 528.53/528.65 kB, main IIFE 699.07/700 kB, add-on 113.74/115 kB and lazy
mesh 11.25/11.7 kB. No budgets are raised. Scatter3d clipping, other-browser shadow verification
and C6's culling/LOD/picking/frame-rate requirements remain open.

Scatter3d follow-up (2026-10-12): sprites, spheres, screen/dashed lines, tubes, ribbons,
text, errors, projections and surface fills now clip at scene axis bounds. Visible and pick
materials reconstruct world coordinates with the active camera and GL viewport; sphere
fragments use their hit depth, and cropped pick targets use their own projection matrix.
Projection sprites clip along the two axes on their wall so their camera-facing quads remain
complete across the fixed wall axis. Distinct defines separate those shader programs.
Tube/ribbon meshes use world-space mesh bounds, including their shadow passes.

Scatter3d drawing now loads with its primitive dependencies on first use. The optional,
experimental runtime `/view` entry shares readiness across stats, hierarchy, finance and 3D;
late results after disposal cannot attach. The shipped-module guard verifies the drawing and
clipping chunk is absent from the initial static closure. The classic add-on's import bridge
was corrected and its shared-export guard includes the new subpath.

Seventeen axis/pick checks pass for normal/reversed ranges and origins 0 and 10¹²; two more
checks pass for translucent markers after resize with both camera projections. Thirteen
scatter3d visual comparisons pass (two interaction/performance examples intentionally skip);
only the reviewed sphere and text baselines change to show clipping at the box edges.
The projection baseline remains unchanged. The [scatter clipping audit](../perf/c6-scatter-clipping-2026-10-12.json)
records the verification and remaining C6 work. All 9,179 unit tests in 672 files and
configured coverage gates pass; the runtime readiness adapter has 100/90/95/100% coverage
(lines/functions/branches/statements). The source interaction run passes 35 checks; its one
center-depth perspective sphere probe was geometrically invalid and all four corrected
boundary/resize checks pass separately. Nine final script checks and both dedicated/shared
scene teardown checks pass with three warm-ups and two measured create/update/destroy rounds.
All 22 package typechecks, tooling/examples, lint, formatting and 22 API reports pass.
All size gates pass: full initial ESM 521.32/528.65 kB working room, scatter view 9.58/10.25,
graph3d 230.12/230.25, main IIFE 699.47/700 and add-on 115.53/116 kB. Graph3d and add-on cap
adjustments are dated in the ledger; full working room and main caps stay unchanged.

Native-object picking follow-up (2026-10-12): generic proxies preserve point/line topology and
share source geometry. Points default to vertex IDs and lines to object IDs; vertex lines
report each segment's provoking endpoint, including a loop's closing edge. Indexed points
retain original vertex IDs. Point footprints match DPR and perspective attenuation using the
full renderer height; orthographic sizes stay fixed. Line widths account for the offscreen
target's pixel ratio. Cropped-frustum culling is disabled for points whose footprint can overlap
the window while their center is outside it. Depth-only occluders now clear earlier IDs when
they win the depth test, fixing a draw-order-dependent hidden hit.

Native browser checks pass for DPR 1/2, both camera projections, attenuation, single-point
cropped footprints, all line topologies, indexed IDs, object-level re-registration and
occlusion. Moving-pointer picks and nine script regressions pass. All unit/coverage gates,
22 package typechecks, tooling, render/examples/tests, lint, formatting, API reports and size
gates pass; the [native picking audit](../perf/c6-native-picking-2026-10-12.json) records
the earlier concurrent-load timeout and isolated passing recheck. The exported shader literal
report changes; interfaces retain their signatures. Private adapter classification was added
to the optional lazy picker build. Graph3d's dated cap grows 230.25→230.75 kB after trims;
full initial ESM is 521.70/528.65 kB working room and the main IIFE is 699.89/700 kB.
Point maps/alpha masks, custom shader silhouettes and dashed line gaps still need a
primitive-specific pick shader; native GL line width follows platform limits.

Acceptance: a 2M-triangle mesh orbits at 30 fps or better on an integrated GPU.

Adaptive-resolution follow-up (2026-10-12): `scene.motionPixelRatio` defaults to a cap of 1
while its camera changes; 0 disables adaptation. After 150 ms idle, renderer-owned leases
restore the latest requested resolution, including DPR updates made during motion. Overlapping
scenes compose their caps; separate figures on a shared renderer keep independent resolution.
Unchanged camera syncs skip adaptation, snapshots update in place, and scene removal/root
replacement/view disposal remove listeners, clear timers and release leases.

The browser check passes camera-flight restoration, opt-out, mid-flight DPR updates and
overlapping two-scene flights with different caps. Animation/interruption/auto-rotation
regressions pass, along with nine script checks and three unchanged idle visual baselines.
The [adaptive audit](../perf/c6-adaptive-resolution-2026-10-12.json) records verification.
All 9,187 tests in 674 files and configured coverage gates pass; both dedicated/shared scene
teardown checks pass after three warm-ups and two measured rounds. All 22 package typechecks
pass, alongside render/3D/test checks, lint, generated types and 22 API reports. An unused
placeholder callback was removed after coverage; the 15 lifecycle checks pass again.
All size gates pass: initial ESM
522.12/528.65 kB working room, main IIFE 699.99/700 and add-on 115.90/116. Graph3d's dated
cap grows 230.75→231.25 kB for its measured 230.97 kB. Culling, mesh LOD and the 30 FPS
integrated-GPU acceptance remain open; this reduction in pixel count is not timing evidence.

Instance-culling follow-up (2026-10-12): cone and bar3d primitives now cull with RTC-local
bounds of their shader-expanded instances. Ordinary MeshPrimitive geometry already used
Three frustum culling. Bar bounds include sizes; cones use a conservative anchor/radial envelope
under nonuniform/reversed scales. Hidden instances do not inflate bounds, zero/nonfinite cone
axis scales disable culling, and unchanged cone transforms skip scans. Visible and pick passes
share the bounds; translucent instance ordering does not change them.

Forty-three focused tests pass, including comparison against exact cone template vertices.
The 21 clipping/pick/draw-count browser checks pass; extended opaque/translucent draw-count
checks pass at origins 0 and 10¹². Off-camera traces skip draw callbacks and resume inside.
Ten unchanged cone/bar visual baselines, nine script checks, and dedicated/shared bar teardown
checks pass. All size gates pass, with a dated add-on cap adjustment 116→116.5 kB for its
116.29 kB result; full ESM 522.58/528.65 kB, graph3d 230.96/231.25 and main IIFE 699.99/700
retain their caps. All 9,190 unit tests in 675 files and configured coverage gates pass;
the bounds helper has 100% coverage in all four metrics. The
[instance audit](../perf/c6-instance-culling-2026-10-12.json) records final verification.
Whole-trace culling does not cull individual instances within
a partially visible trace; marker/line and huge-mesh chunk culling, LOD and FPS acceptance remain open.

### V2-C7 — Order-independent transparency · P1 · M

Evidence: "Weighted blended order-independent transparency … is deferred (P2)" and
`MESH_SORT_LIMIT = 500_000` (`packages/render/src/primitives/transparency.ts:17, 22`).

- [ ] Weighted-blended OIT as a render-target pass in `RenderRoot`, opt-in per scene.
- [ ] SwiftShader baselines; fall back to sorting where float targets are missing.

Acceptance: overlapping translucent isosurfaces look the same from every camera angle.

### V2-C8 — Memory, leaks and the context budget · P0 · M · ✅ Done (2026-10-12; local Chromium acceptance)

Evidence: leaks L1, L1b and L2 are open (`docs/release/browser-support.md:129-138`); the troika
glyph generator holds an extra WebGL context (B:217); nine overlay maps exceed Chromium's context
limit (spike G). V2-E3 adds a second WebGL library per map.

- [x] Fix the three leaks; keep the nightly 100-cycle test and add a heap budget to it
      (local Chromium validation; hosted/cross-browser results remain unverified).
- [x] Remove the glyph generator's context (CPU byte atlas; local Chromium and packed consumers).
- [x] One managed context budget across charts, CPU text and participating MapLibre integrations;
      seven-context limit documented and verified locally in Chromium.
- [x] Bounded scratch pools for worker, sliced-fallback and default native statistical/3D calc;
      result and input-conversion arrays retain independent ownership.

Buffer-ownership follow-up (2026-10-12): L2's shared-renderer text-buffer allowances are
removed. A lazy Holochart adapter disposes glyph geometry before replacing or deleting its
uploaded attributes, including empty batches; failed text-engine loads still retry. A separate
SPLOM leak left two dimension columns allocated when the final drawn cell referenced another
column. Final cleanup now includes all matrix attributes. A single registered geometry retains
ownership across replacements until a new draw, final-cell removal or teardown, preserving shared column uploads
and avoiding leaks when replacement geometry never draws.

The initial 24-family shared smoke sweep passes 23 cases and identifies SPLOM's two remaining
buffers. After the matrix fix, Cartesian, SPLOM and lit 3D pass ten rounds. Final Cartesian and
SPLOM fifty-round checks pass exact GPU/context/DOM/listener/live-instance checks and the
48 kB-per-round heap budget. Used heap grows 31–33 kB per round; baseline-heap acceptance remains
unproven. The [dated audit](../perf/c8-buffer-leaks-2026-10-12.json) retains raw counter snapshots.
The nightly 100-round job remains intact. L1/L1b, the glyph-generator context, combined context
budget, typed-array pools and complete mixed-dashboard acceptance remain open.

Verification: the full checkpoint passes 9,101 tests in 653 files with coverage gates; the final
adapter and empty-matrix cleanup pass 300 focused tests with changed-algorithm coverage
(97.89% lines, 98.3% functions, 91.37% branches, 95.97% statements). Seven visual baselines pass
(two explicitly excluded interaction/performance examples). Render/tooling typechecks, 16 package builds, all
21 unchanged API reports, ESLint and size gates pass. Full initial ESM is 527.615/545 kB with
C9's unchanged 528.65 kB working-room gate. Lazy text falls 46.63 → 46.073 kB. The single-file
script inlines the ownership fix and measures 699.304/699.5 kB, with a dated ledger for its
0.299 kB growth from the prior checkpoint. No other budget changes.

Native texture-ownership follow-up (2026-10-12): L1/L1b allowances are now removed too.
Each renderer captures its native texture callback at allocation initialization and invokes only
that callback during teardown; other charts keep their shared atlas and lighting textures.
Context restoration detaches obsolete callbacks and watches the new native properties map.
Native teardown's remaining shader programs are destroyed in the retiring context. This
backend-specific initialization-slot dependency is confined to one adapter and verified against
Three 0.180.0 source and a real minimum-peer texture/frame/restoration probe.

All 49 family/coverage cases have passing resource results: 45 together, and indicator/geo's
four cases unchanged on an isolated one-worker recheck. The initial run's geo warm-ups timed out
under 107–176 load on ten cores; indicator logged failed-fetch page errors. Those failures remain
in the [dated ownership audit](../perf/c8-texture-leaks-2026-10-12.json). Cartesian dedicated/shared
and lit 3D pass ten rounds; restoration preserves frames and teardown, and purging one dedicated
and one shared chart leaves the other charts' frames intact. The full 9,112-test suite in 654
files passes every coverage gate. Ownership coverage passes all four 90% metrics; render/tooling
typechecks, 16 builds, 21 unchanged API reports and ESLint pass.

Initial full ESM is 528.086/545 kB and retains C9's unchanged 528.65 kB working-room gate.
After consolidating teardown code, the 0.471 kB backend fix has dated partial/script ledger costs;
no full ceiling or working-room gate is raised. A final fifty-round dedicated Cartesian check
returns every resource/context/DOM/listener/live-instance counter to its starting value and
passes the 48 kB-per-cycle heap budget. Used heap grows 21.9 kB per cycle, so return-to-baseline
heap and complete mixed-dashboard acceptance remain unproven. The glyph-generator context,
combined context budget and pools remain open at that checkpoint.

CPU glyph-atlas follow-up (2026-10-12): the bundled Troika engine generates SDF bytes into an
unpremultiplied RGBA atlas and uploads it through each chart's renderer. Its four channels remain
independent; atlas resizing preserves existing glyphs. A build adapter embeds the byte writer
inside the serializable SDF factory, retains the upstream JavaScript distance calculation, and
fails if upstream integration markers change. Render's published lazy chunk includes the adapted
engine, so installed consumers need no custom bundler plugin. Sandbox and docs source builds use
the same adapter. Unused native glyph-upload shaders are removed.

Six simultaneous charts create exactly five WebGL2 contexts (four dedicated and one shared),
with no text context and no glyph gaps after settling. Worker SDF generation and the no-worker
fallback both produce populated byte atlases. Seven context-restoration/teardown/glyph checks,
28 existing visual baselines (three excluded examples), and installed Vite/IIFE consumers pass
locally. Packed consumers each allocate exactly two contexts for their two charts. Five byte
atlas/build tests pass, including serialization and exact parity with the upstream CPU SDF.
The adapter's four coverage metrics exceed 90%. Lazy text is 43.59/49 kB and the IIFE is
697.37/700 kB; all size gates pass without budget changes. Full initial ESM remains 528.10 kB.
The full 9,117-test suite in 656 files passes all coverage gates; render/tooling types,
lint, formatting, 16 package builds and all 21 API reports pass (only one generated warning line
number changes). See the [dated glyph audit](../perf/c8-cpu-glyphs-2026-10-12.json). CPU first-draw latency,
other-browser results, combined chart/map context accounting, pools and baseline-heap acceptance
remain to be measured or implemented; C8 remains in progress.

Combined context accounting (2026-10-12): `@mk7s/holochart-render` exposes experimental
`contextBudget()`, `reserveWebGLContext(owner)` and `ContextBudgetError`. Dedicated and shared
native renderers reserve before construction, including custom factories and distinct shared
context-attribute pools. The single ledger replaces the old default-renderer-only counter.
Automatic sharing starts earlier when maps occupy slots; one slot remains available for shared
rendering until a shared renderer exists. The limit is seven managed contexts and applies to
explicit dedicated requests too. Text uses none and exports reuse the shared renderer.
Reservations survive transient context loss and release after teardown or failed initialization.
A budget rejection passes through chart mounting as a typed allocation error without showing
the WebGL-unavailable fallback.

The MapLibre spike reserves map slots and releases them on removal or failed startup; hosted
Holochart layers reuse the map context and overlay roots reserve independently. The new mixed
fixture draws four offline MapLibre maps and four charts in exactly seven native contexts.
Both an additional map and a public `createChart` dedicated request reject before allocation;
the displayed frame is unchanged and no existing context is lost. A removed map's slot is
reused, and destroying everything returns actual live contexts and the ledger to zero. The
forty-chart dashboard also passes frame parity, hover, concurrent exports and final shared
teardown with five contexts. All six browser checks pass. The final full suite passes 9,123
tests in 657 files and all coverage gates. All 22 package and tooling typechecks, 16 builds,
21 API reports, lint, formatting and size gates pass. The five new exports are experimental.
Full initial ESM is 528.448 kB within the unchanged 545 kB budget and 528.65 kB working-room
gate. Four affected partial caps have dated 0.25 kB ledger adjustments after counter consolidation. The
[dated budget audit](../perf/c8-context-budget-2026-10-12.json) retains raw results.
Unrelated WebGL clients must reserve explicitly, integrations must use one render-module
instance, and a future tile-map package must adopt the same boundary. The policy does not
guarantee a browser's context capacity. Buffer pools, other-browser verification, CPU text
startup timing and fifty-cycle mixed-dashboard baseline heap remain open.

Calc scratch pools (2026-10-12): the optional runtime worker entry exposes `CalcArrayPool`,
`CalcScratch` and `createPooledCalcHandler`. Each pooled handler owns up to 4 MiB and 128 cached
arrays, keyed by exact constructor and length. Requests have exclusive borrowing scopes;
returned buffers become output-owned and are never cached. Detached, shared and partial storage
is excluded. Completion, failure and cancellation close scopes; handler/host disposal aborts
work and retires the cache, including late returns from an already active request. The base
`createCalcHandler` remains free of the pool implementation, preserving smaller scatter/graph
workers. The experimental task contract accepts optional scratch as its third argument.

Histogram workers reuse average counts, point-to-cell indices, tracking/normalization and CSR
cursors. Contour gap filling reuses masks and order/frontier arrays. Iso/streamtube extraction
reuses fixed-size construction pages, copying finished columns into independent result arrays.
These paths also run in the sliced main-thread fallback. A fifty-request allocation audit
records six histogram scratch allocations with 294 reuses, five iso allocations with 245 reuses,
and three streamtube allocations with 147 reuses. Every completed request has zero borrowed
arrays; disposing each handler leaves zero cached bytes. Inputs and first outputs are preserved.
The [dated pool audit](../perf/c8-calc-pools-2026-10-12.json) is reproducible with
`node --conditions=source tools/bench/src/calc-pool.ts`; it measures allocations, not browser
timings or total heap. Default synchronous native calcs still allocate independently, so pool
adoption remains in progress. C8's fifty-cycle mixed-dashboard baseline heap is also unproven.

Verification: 253 focused worker tests and the full 9,139-test suite in 661 files pass every
coverage gate. The pool and pooled-handler modules have 100% coverage in all four metrics.
All 23 selected Chromium worker checks pass; the opt-in 256³ responsiveness profile is skipped.
All 22 package and tooling typechecks, 16 builds, 21 API reports, lint and formatting pass.
Only the experimental runtime worker subpath report changes. Splitting the pool from the base
transport removes scatter/graph cap overruns; six dated ledger entries cover the remaining
optional/lazy growth. Initial full ESM stays within 528.65 kB working room and the IIFE stays
within 700 kB, with no initial-entry budget changes.

Native scratch adoption (2026-10-12): `CalcContext` now offers experimental `withScratch` and
optional `scratch`. The chart loads one bounded native pool on first use and retires it on
teardown, including imports that complete late. Aborted/failed calcs close their scopes and
returned buffers remain output-owned. Disposing a pool during an async callback prevents a
late result from reviving it. A failed pool initialization can retry. The chart transaction test
preserves earlier calcdata across restyles and returns cached bytes to zero after purge.

Default native histogram aggregation/CSR scratch, contour gap masks, iso growth columns and
spaceframe indices, and streamtube growth/RK4 arrays now use this scope. The native allocation
audit records fifty jobs per path with no further scratch allocations after warm-up: six
histogram arrays/294 reuses, five iso arrays/245 reuses, eight stream arrays/392 reuses, and
four gap arrays/196 reuses. Inputs and first outputs are preserved; disposal leaves zero cached
bytes. Result arrays and unpooled input conversions still allocate independently. See the
[native pool audit](../perf/c8-native-calc-pools-2026-10-12.json), reproducible with
`node --conditions=source tools/bench/src/native-calc-pool.ts`.

Histogram module calc now awaits its on-demand binning math, while direct pure helpers remain
synchronous. Shared empty/aggregation metadata is separate so it does not drag the binner back
into the initial chunk. The native binner is gated independently at 1.551/2 kB. Full initial
ESM is 528.113 kB within the unchanged 528.65 kB working-room gate; the IIFE is
699.049/700 kB. Five small partial caps have dated 0.25 kB hook-cost ledger adjustments.
Verification: the full suite passes 9,152 tests in 667 files and all coverage gates. Both new
native lifecycle modules have 100% coverage in all four metrics. All 23 selected Chromium
worker/native first-draw and export checks pass; the opt-in 256³ responsiveness profile is
skipped. All 22 package typechecks, tooling typechecks, 16 builds, 21 API reports, lint,
formatting and size gates pass. Four API reports record the additive experimental calc-context
and scratch-type changes. This allocation evidence is not a browser timing or total-heap
measurement. At this checkpoint, C8's fifty-cycle mixed-dashboard baseline heap and
other-browser results remained unproven.

Mixed-dashboard acceptance (2026-10-12): `mixed-leak.spec.ts` passes fifty concurrent
mount/update/purge cycles in Chromium SwiftShader. Each dashboard creates Cartesian, density,
hierarchy, lit scene, vector-field and volume charts plus two offline MapLibre maps, using
default native calc scratch. Four dedicated chart contexts, one shared context and two maps
fill the seven-context ledger; every teardown returns it and live contexts to zero. Destroyed
renderers retain no geometries, textures or programs. Ten five-cycle checkpoints have exactly
the warmed DOM/listener/observer and live-instance counts, including MapLibre maps. The final
post-GC main-thread heap is no greater than the last warmed baseline sample, without a byte
allowance. The local check takes 12.7 minutes and is opt-in with `MIXED_LEAK_CHECK=1`; a separate
Chromium nightly job runs it once, retains samples on success and failure, and preserves the
existing hundred-cycle family jobs.

The [mixed-dashboard audit](../perf/c8-mixed-dashboard-2026-10-12.json) preserves the initial
full run's raw samples and its stricter five-cycle heap assertion failure, the interrupted
DevTools-handle rerun, and the final passing endpoint/census check. The initial full run ends
149,476 bytes below its last warmed sample despite an earlier 18,232-byte peak above the warm-up
maximum. The acceptance assertion checks the specified fifty-cycle endpoint; intermediate heap
samples remain diagnostic, while resource and census equality is required at every checkpoint.
The shared probe now retires dead weak-reference bookkeeping and releases all DevTools census
handles as one object group. Future local runs save `mixed-dashboard-baseline.json` independently
of trace retention. Hosted nightly, other-browser, worker-mode mixed-dashboard and CPU timing
results remain unverified; this local acceptance does not establish those results.

Seven original Cartesian/density/shared-scene/shared-volume and registered-family coverage
browser rechecks pass after extracting the probe (two measured rounds per family, plus three
warm-up rounds). Example/test typechecks, changed-file lint, formatting and nightly workflow
lint pass. This checkpoint changes test infrastructure and fixtures; SDK production code and
bundle/API gates are unchanged.

Acceptance: 50 mount and purge cycles of a mixed dashboard return to baseline heap and contexts.

### V2-C9 — Bundle strategy for v2 growth · P0 · M · ✅ Done (2026-10-12; local acceptance)

Evidence: full ESM 540.0 kB of 542 kB; ceiling 560 kB needs an ADR to move
(`docs/release/bundle-size.md:5-13, 175-178`).

- [x] Rule in CONTRIBUTING: new families ship as opt-in packages or lazy chunks.
- [x] Find 15–20 kB to give the default bundle working room; candidates are the 76 locale format
      tables, schema descriptions already stripped (ADR-020), and troika.
- [x] A size entry and budget for every new package in this file. New published JavaScript
      packages must have a whole-package measurement and budget before `pnpm size` passes;
      existing report-only entries remain grandfathered. Planned packages acquire their entries
      when created; this does not claim those packages are implemented.

Acceptance: the full bundle has at least 3% headroom when the first v2 minor ships.

Worker diet in progress (2026-10-12): `@mk7s/holochart-core/worker` isolates scale reconstruction,
range-break math and pure data/bin helpers from the schema/plugin registry. Shared engines keep
native conversions, all eight built-in mappings and captured plugin definitions unchanged;
registered 3D mappings stay in the cooperative page fallback. Standalone worker artifacts omit
registration validation and package imports, enforced by an architecture check. The 3D add-on
reuses the main script's shared array helper instead of duplicating core state.

Local worker sizes shrink: 3D 20.39 → 13.86 kB, 3D script client 23.11 → 17.08,
stats 27.88 → 21.53 and stats script client 31.51 → 25.28. The fully bundled new worker
subpath is 6.379/6.6 kB. Worker/client gates are tightened with measured ledger entries.
Initial adapters add small costs to partial entries; full ESM is 547.84/548 kB with its 560 kB
ceiling unchanged. This does not meet the default bundle's 15–20 kB diet or 3% working-room
acceptance; both remain open. The original locale and Troika candidates are already outside
initial core/text code. Next savings need measured family-specific calc/view boundaries.
Verification: all 9,034 unit tests in 641 files pass with every coverage gate. All 22 package
typechecks (cache bypassed), tooling typechecks, 16 builds, 21 API reports, package lint, config
usage, ESLint, formatting and size gates pass. The 23 Chromium checks cover packed worker CSP,
private buffers and native/worker byte parity; Vite first draw/export parity; and IIFE sibling
worker loading for 3D, histogram, contour and scatter. All eight scale mappings retain conversion
parity; registered scene mappings stay on the page without starting a worker. The artifact and
size-policy guards pass, and all 211 runtime files remain within 800 lines.

Contour drawing boundary (2026-10-12): contour and histogram2dcontour views load their drawing
and label-placement code on first use. A hidden primitive keeps readiness pending through
loading, after which the settle loop waits for newly created fill/text work. Pending updates
use the latest context, and disposed views do not draw. The factory's public signature and
level-formatting export remain unchanged. Single-file scripts use the synchronous renderer
directly, keeping the IIFE within its existing 699 kB budget (698.542 kB measured).

Full initial ESM falls 547.835 → 544.510 kB (3.325 kB recovered), with a tightened 545 kB
budget. The deferred view is 5.638/5.9 kB and has a named size entry and ledger entry. Separate
compression and the loader add about 2.313 kB to combined initial-plus-view gzip size when a
contour is used. The 560 kB ceiling is unchanged; the default diet and 3% budget headroom remain
open. Verification: all 9,037 unit tests in 642 files pass with every coverage gate, along with
16 builds, 21 API reports, package lint, tooling typechecks, ESLint, formatting, config usage,
architecture and size gates. A browser test holds the renderer download and proves readiness
waits; cold/warm exports match. Six Vite/IIFE native/worker contour export comparisons and
15 existing contour visual baselines pass (one pre-existing skipped case).

Parallel drawing boundary (2026-10-12): `parcoords` and `parcats` load their drawing and gesture
code on first use through a shared private readiness adapter. Schemas, defaults, calc, hover
queries and description hooks remain available synchronously. Pending contexts, failed loads,
failed draws and disposal have lifecycle tests. Once loaded, view creation remains synchronous.
The IIFE uses the original synchronous factories and stays 698.542/699 kB.

Initial full ESM falls 544.510 → 539.386 kB: another 5.124 kB, or 8.449 kB recovered since
the default diet began. The 545 kB budget stays in place to preserve working room (5.614 kB,
1.03%); the 560 kB ceiling stays unchanged. Deferred parallel views are 6.372/6.6 kB and have
their own entry and ledger record. Separate compression and the adapter add about 1.248 kB
when both parallel views load. C9's 15–20 kB diet and 3% budget headroom remain open.

Verification: the full coverage run passes 9,041 unit tests in 643 files and every coverage
gate. A subsequent 22-test guard/loader run also passes, including four new artifact checks that
follow static imports and source maps to keep all three drawing families out of the initial
stats closure. Unit CI now builds package artifacts before running those guards and worker tests.
All 22 package typechecks, tooling typechecks, 16 builds, 21 API reports, package lint,
ESLint, formatting and size gates pass. Nine Chromium readiness/gesture tests pass; parallel
source/IIFE exports match, and nine existing visual baselines pass (three explicitly skipped).

Hierarchy and indicator boundaries complete the local diet (2026-10-12): treemap/icicle share
one deferred rectangle renderer; sunburst and Sankey drawing/drill-down/dragging and indicator
gauge/number layout/drawing load on first use. Schemas, calc, layout and query hooks stay initial.
Package-private adapters follow the tested readiness/lifecycle contract without new public API.
The IIFE selects synchronous factories and remains 698.542/699 kB.

Full initial ESM is 527.144/545 kB: 7.598 kB recovered from hierarchy views and 4.644 from
indicator, bringing the total to 20.691 kB from the 547.835 kB baseline. Working room is
17.856 kB (3.28%). The new `full-headroom` gate measures that same initial file against
528.65 kB (97% of 545), preserving the 3% acceptance. Deferred hierarchy views are
9.817/10.2 kB and indicator is 4.816/5 kB. All new chunks and worker subpaths have measured
entries and ledger records; all 16 published workspace packages have whole-package entries.
Future published packages require budgets through a manifest guard in the size command. If all
deferred view families load, separate compression/adapters add 5.952 kB to combined gzip size;
the initial savings are not a reduction in total code for those charts. The 560 kB ceiling
stays unchanged. V2-A3 hosted calibration remains open, and the new gate must pass there before
the first v2 minor ships.

Verification: all 9,062 unit tests in 647 files pass with every coverage gate; all 22 package
typechecks, tooling typechecks, 16 builds, 21 API reports, package lint, config usage, ESLint,
formatting and size gates pass. Artifact guards inspect the actual three package closures and
lazy chunks. Thirty interaction/readiness checks passed together; the corrected UTF-8 indicator
source/IIFE comparison passes separately. Tests cover cold/warm exports, held drawing downloads,
drill-down, node dragging, animated flow and a held extruded-treemap renderer. Forty-one visual
cases passed together, and the bullet-gauge case passed in isolation after the failed run showed
all text missing at the text engine's ten-second timeout; two examples explicitly skip visuals.

### V2-C10 — WebGPU backend · P2 · XL

Start when: V2-B3 is done and a spike shows a win on a real workload (compute binning for V2-C3
or large-graph simulation). Scope then: TSL ports of the primitives, a backend flag, a second
visual baseline set. Deferred by ADR-009 and B:929.

### V2-C11 — OffscreenCanvas rendering · P2 · L

Start when: V2-D4 has moved hover labels off the DOM, since `Chart` requires an `HTMLElement`
and overlays are DOM/SVG today (`runtime/src/fx/labels.ts:10-11`).

---

## Track D: export and headless

| ID    | Item                                             | Pri | Size | Prior ID    |
| ----- | ------------------------------------------------ | --- | ---- | ----------- |
| V2-D1 | SVG export for 2D charts                         | P0  | XL   | S3.4, E18.2 |
| V2-D2 | PDF export                                       | P1  | M    | E18.2       |
| V2-D3 | Headless rendering: Node API, CLI, image service | P1  | L    | E18.6       |
| V2-D4 | Exports match the screen                         | P1  | M    | E5.7        |
| V2-D5 | Large images, clipboard and data export          | P1  | M    | E18.8       |

### V2-D1 — SVG export for 2D charts · P0 · XL · In progress (2026-12-06)

First slice: `toImage({ format: 'svg' })` uses the settled, offscreen chart. A vector emitter
reads the 2D primitives in viewport order and falls back to labeled PNG layers for unsupported
draws. It also works from `downloadImage` and the modebar camera button. See decision 3.

- [x] Vector emitter interface that each primitive implements beside its
      GPU draw (rect, line, marker, text, fill, arc).
- [x] Verify the full gallery across Cartesian, pie and polar, then hierarchy, Sankey, finance
      and tables.
- [x] Add vector coverage for patterned and gradient fills, per-point line styles,
      padded/rounded arcs, custom/continuous-color markers and wrapped text.
- [x] Standard labels as real `<text>` with embedded or referenced fonts.
- [x] Heatmap, image and 3D embed as raster inside the SVG, labelled in the output.
- [x] Expand the Chromium SVG-to-PNG comparison (Cartesian, pie, polar, heatmap and 3D) to a
      gallery suite.
- [x] Verify opening and editing representative SVGs in Inkscape.
- [ ] Verify opening and editing in Illustrator.
- [x] Load the serializer lazily in ESM and through a script companion for classic builds.

**Gradient and gallery checkpoint (2026-12-11).** Horizontal, vertical and radial area fills
export as editable paths and gradients. The renderer passes the existing triangulation to
the vector emitter for the drawn polygon bounds. SVG preserves authored stops, reversed
endpoints and alpha. PDF uses native shading and samples the renderer's colorscale when
coincident stops would produce invalid stitching bounds.

Pinned Chromium passed 20 export interaction cases, including SVG-to-PNG comparisons for
`area/gradient`, `treemap/basic`, `sankey/basic`, `candlestick/basic` and `table/basic`
under the existing 2% pixel-difference limit. The table check verifies editable wrapped cell
text. The same five examples passed their visual baselines. Packaged ESM passed the PDF lazy
load check, and the classic companion passed the SVG and PDF hard-stop regression. The
classic SVG companion grew from 5,196 to 5,866 gzipped bytes, and the main script grew by
6 bytes to 710,099. The size check still flags core + scatter (697 bytes over) and basic
(617 bytes over).

A separate pinned Chromium audit enumerated all 140 examples in `area`, `bar`, `line`,
`scatter`, `pie`, `polar`, `treemap`, `sunburst`, `icicle`, `sankey`, `candlestick`, `ohlc`
and `table`. The gallery tags skipped 10 examples. The 130 rendered examples produced 132
charts. All matched their PNGs within 2%, with the largest difference at 1.12% for
`table/virtualized`. Of those charts, 35 used at least one labeled raster fallback,
including `area/pattern`, `pie/patterns` and `polar/mixed`.

Scoped `pnpm verify` passed all 4,536 related tests. The renderer's pattern coverage
property had also failed on the integration base with
`FC_SEED=-257238388`. Its grid sampled the same phase in each of four tiles and missed a thin
cross hatch. The test now samples 161 points per axis. The failing seed and eight repeated test
runs pass with the existing coverage tolerance.

**Pattern checkpoint (2026-12-11).** SVG exports editable hatch and dot tiles for supported
rectangles, filled polygons and arcs. Tile geometry follows the renderer's phase and spacing.
Identical tiles are shared within a batch, and SVG applies primitive opacity after compositing
the foreground and background. All 12 patterned gallery cases export with editable tiles and
no labeled raster layers. Chromium and WebKit matched their PNGs within 2%. Firefox's
`bar/pattern-print` case measured 2.29% at the hatch edges and text and has a 2.5% limit.
Firefox used the 2% limit for the other fixtures. All 32 targeted Chromium export tests and
the 12 affected Chromium visual baselines passed. The Chromium bundle suite passed 81 tests
with one skip. The classic SVG companion also passed in Firefox and WebKit. Scoped
`pnpm verify` passed 4,595 tests, and the API reports and docs page lint passed.

The classic SVG companion measures 6,616 gzipped bytes, up from 5,866, and the main classic
script measures 710,255 bytes, up from 710,099, using `gzip -n9`. Full ESM measures 523.99 kB.
The two existing size-limit failures remain: core + scatter is 707 bytes over and basic is
606 bytes over.

PDF retains its raster fallback for patterned batches. Poppler's native tiling preview showed
diagonal seams. For the bar fill-mode example, the comparison with the renderer PNG fell from
12.89% to 4.83% with the raster fallback. The fallback also improved the rendered area, pie and
polar previews.

**Wedge checkpoint (2026-12-11).** Padded and rounded wedge primitives export as editable
paths. The contour uses the renderer's pad offset and clamped corner radii, including collapsed
inner arcs and the padded inner edge of wedges wider than 180°. A separate inset fill keeps
translucent and transparent inside borders consistent with the WebGL renderer.

The browser fixture covers padded and rounded wedges, a full ring, a border that fills a thin
gauge, a transparent border and a wedge erased by padding. The Chromium SVG and the one-page
PDF rendered by Poppler had no pixels flagged against the fixture PNG by the export comparison.
A separate contour probe checked the wedge and inset fill against the renderer's signed
distance at over 1.1 million sampled points. Its seven differences were within 0.03 CSS px of
an edge.

Pinned Chromium passed 33 export tests and 9 visual baselines without baseline updates.
Firefox and WebKit each passed 13 wedge and pattern export cases. The packaged Chromium
suite passed 81 tests with one skip. Scoped `pnpm verify` passed all 3,816 tests, and the
API report check and docs page lint passed.

The classic SVG companion grew from 6,616 to 6,838 gzipped bytes using `gzip -n9`. The main
classic script measures 710,255 bytes and full ESM measures 523.98 kB. Core + scatter and basic
remain over their limits by 704 and 604 bytes, respectively.

**Line checkpoint (2026-12-11).** Lines with varying segment widths or vertex colors export as
editable SVG paths and gradients. Segment boundaries use the renderer's join bisectors and
cap geometry. Dashes keep their phase across segments and reset at line breaks. Uniform
subpaths still export as a single SVG stroke.

The browser fixture covers translucent colors, all join and cap styles, zero widths, zero-length
round dots, duplicate points and explicit breaks. The Chromium SVG differed from the renderer PNG
by 0.029% of pixels. Opaque styled lines use vector paths and native gradients in PDF and the
Poppler render differed by 0.041%. PDF keeps the existing PNG fallback for translucent line
gradients because PDFKit's opacity masks produced color artifacts at joins. The corresponding
PDF preview differed from the PNG by 0.278%.

Pinned Chromium passed 34 export interaction cases and nine visual baselines. The styled-line
fixture also passed in Firefox and WebKit with the final render subpath. All four targeted
packaged browser tests passed, including the classic companion's lazy load and line gradient.
Scoped `pnpm verify` passed all 3,828 tests. API reports, docs page lint and lint for all 19
published tarballs passed. The package-install suite passed 10 of 12 checks. Its two strict
TypeScript fixtures still hit the MapLibre declaration issue recorded under V2-E3.

The CPU line geometry loads through a separate render subpath for export. It measures 805 bytes
gzipped. The ESM SVG exporter measures 8.53 kB, and the classic SVG companion grew from 6,838
to 8,453 bytes with `gzip -n9`. Full ESM remains at 523.98 kB. Core + scatter and basic are still
over their limits by 730 and 630 bytes, each 26 bytes above the previous checkpoint. The SVG
exporter has its own on-demand size budget. The combined decision-tree lazy subtotal was
28.66 kB, and the decision-tree entry's remaining on-demand chunks measure 20.81 kB.

**Marker checkpoint (2026-12-11).** Registered SVG symbols export as reusable paths with their
viewBox, anchor, fill rule, rotation and marker variants. SVG masks and PDF soft masks preserve
the inside edge of transparent and translucent outlines. Point colors use the same packed data
and lookup texture as the renderer, including reversed domains, alpha and missing values.
Marker batches with image sprites or `text:` glyphs use the existing raster layer.

Three gallery cases and a fixture with implicit path closure, holes, and clear or translucent
borders passed the 2% SVG-to-PNG tolerance in Chromium, Firefox and WebKit. The fixture PDFs
had no image objects. Poppler's previews differed from the PNGs by 0.23% in Chromium and 0.29%
in Firefox and WebKit. All 38 Chromium export cases passed across the scoped suite and isolated reruns.
Three affected visual baselines passed without updates. The packaged browser suite passed 81
tests with one skip, and the two packaged SVG and PDF smoke tests passed again on the final build.
Scoped `pnpm verify` passed all 4,645 related tests. The API report check and docs page lint passed.

The ESM SVG exporter is 9.23 kB gzipped and the classic SVG companion is 9.18 kB. The main
classic script measures 712.04 kB against its 712.5 kB limit after moving marker shader
documentation out of the shipped strings. Full ESM measures 523.57 kB. The two existing size
failures improved. Core + scatter is 280 bytes over its limit, and basic is 204 bytes over.

**Wrapped text checkpoint (2026-12-11).** Fixed-position labels carry their settled line breaks
and baselines from the text renderer into SVG and PDF. Chromium, Firefox and WebKit passed the
fixture with soft wraps, an explicit blank line, a rotated center-aligned label and right-aligned
text. The PDFs retained selectable text, kept the font files, and rendered in Poppler within
0.71% of their PNGs.

Inkscape 1.2.2 opened the SVG and changed the fill on four text objects while preserving their
contents. It reported limited support for embedded fonts. With the Arial fallback, the default
label fixture's Inkscape rendering differed from Chromium's PNG by 0.78%, down from 2.65% with
the generic fallback. It also edited labels in `scatter/text-labels`, `table/basic` and
`polar/mixed`. Those previews differed from Chromium's PNGs by 0.21%, 0.51% and 0.08%.
Illustrator acceptance remains open.

The Chromium gallery audit enumerated 183 examples across 19 families. The standard harness
rendered 173 charts from 171 examples, and all stayed within the 2% SVG-to-PNG limit. The largest
difference was 1.86% for `bar/pattern-print`. There were 39 charts with labeled raster layers.
The 12 examples tagged `no-visual-test` ran separately. For the four live streams, both exports
used the same captured figure. Eleven of those 12 met the limit. The 100,011-node
`treemap/large` differed by 11.10% before the rectangle repair below.

All 39 Chromium export interaction cases passed, along with three visual baselines for labels
and tables. The classic SVG and ESM PDF smoke tests passed on the final build. In the broader
bundle suite, 79 passed and one skipped. The two failures, the classic GL alias comparison
and the live CSV share test, passed in isolation. All 19 tarballs passed package lint. Ten
package-install cases passed. The two strict TypeScript fixtures still hit V2-E3's optional
MapLibre declaration issue. Scoped `pnpm verify` passed all 4,506 related tests.

The ESM and classic SVG exporters measure 9.26 kB and 9.21 kB gzipped, respectively. The text
engine measures 43.05 kB against its 49 kB budget. The main classic script is 712.16 kB, and
full ESM is 523.59 kB. Core + scatter is 296 bytes over its existing limit, and basic is 217
bytes over.

**Collapsed rectangles checkpoint (2026-12-11).** SVG now applies the rectangle vertex shader's
empty-span threshold after pixel snapping and before drawing centered borders. Centered borders
also keep square corners when the underlying rectangle has zero corner radius. On
`treemap/large`, the per-pixel difference dropped from 11.10% to 0.58%. The SVG shrank from
23,607,427 bytes to 228,330 bytes and retained vector tiles.

The 39 Chromium export checks and the two packaged SVG and PDF smoke tests passed again.
The ESM SVG exporter measures 9.27 kB gzipped and the classic companion measures 9.22 kB.
Core + scatter and basic remain over their existing limits by 296 and 223 bytes.

The final Chromium audit ran all 183 examples in the 19 families above and compared 185 charts.
All passed the 2% limit, including the 12 previously skipped examples. The largest difference
was 1.86% for `bar/pattern-print`. Forty-two charts used labeled raster layers. Scoped
`pnpm verify` passed all 3,818 related tests, and the API reports are current.

Acceptance: 2D gallery examples export to SVG that opens in Inkscape and Illustrator with
editable text, within a set pixel tolerance of the PNG.

### V2-D2 — PDF export · P1 · M · ✅ Done (2026-12-06)

- [x] PDF from the V2-D1 emitter, with embedded fonts and RGB-to-CMYK proofing guidance in the
      export guide. The physical page uses 96 CSS px per inch. `scale` only changes raster sampling.

Acceptance: a figure exports to a single-page vector PDF at a stated physical size.

### V2-D3 — Headless rendering: Node API, CLI, image service · P1 · L · In progress (2026-12-06)

The initial Node package runs the existing browser exporters using managed Chromium. It can reuse
a warm browser across calls and isolates each figure in a new context. No display or external
asset server is required.

- [x] `@mk7s/holochart-export`: figure JSON in; PNG, JPEG, WebP, SVG or PDF bytes out through
      headless Chromium.
- [x] A `holochart` CLI: `export`, `validate`, `schema`.
- [ ] Browser-free SVG once V2-D1 has no DOM dependency.
- [ ] A container image for use as an export service.
- [x] Used by V2-H3 for Python `write_image`.

**2026-12-13.** Headless exports and descriptions now support the optional network, decision
tree and distribution traces (V3-AG3). Graph workers use the same isolated page origin as the
renderer. The built CLI rendered a 360 × 240 PNG and returned the graph's node and link counts
with both display environment variables unset. The container service and browser-free SVG remain
open.

**Tile maps (2026-12-13).** The Node exporter serves its packaged MapLibre modules and worker
from the isolated page origin. The tile-map export companions put the basemap under the
Holochart traces in PNG and SVG. Chromium verified the three tile-map trace types with the
default basemap and confirmed that the renderer blocks outbound tile requests.

Initial acceptance: `npx --package=@mk7s/holochart-export holochart export fig.json -o fig.png`
works on a machine with no display, once Chromium is installed.

### V2-D4 — Exports match the screen · P1 · M

Evidence: hover labels, spikes and modebar are DOM overlays that exports leave out
(`runtime/src/export/image.ts:7-8`); "a WebGL label renderer is planned (E5.7)"
(`core/src/config/schema.ts:182-187`); annotation `hovertext` is "declared; hover labels for
annotations are not drawn yet" (`core/src/layout/annotation-attributes.ts:148, 156`).

- [ ] A WebGL hover label renderer on the SDF text path, selectable with `hoverRenderer`.
- [ ] Annotation hover labels.
- [ ] An option to include the current hover and selection state in an export.
- [ ] Rich labels that wrap and ellipsize (`render/src/primitives/text-layout.ts:115`).

Acceptance: an export taken with a hover label showing contains that label.

### V2-D5 — Large images, clipboard and data export · P1 · M

Evidence: export fails above the GPU's drawing-buffer size (`runtime/src/export/image.ts:93-98`).
V4-S1 copies slide-sized images via Share, and BW-30 adds the general PNG and CSV actions.

- [ ] Tiled rendering for images beyond the buffer limit.
- [x] Copy an image to the clipboard and download plotted data as CSV, with opt-in modebar
      buttons for both. Verified in Chromium, Firefox and WebKit (BW-30).

Acceptance: a 16k-pixel-wide poster exports on a GPU with a 4096 limit.

---

## Track E: chart catalogue

| ID     | Item                                                        | Pri | Size | Prior ID            |
| ------ | ----------------------------------------------------------- | --- | ---- | ------------------- |
| V2-E1  | Plotly mock corpus runner and importer                      | P0  | L    | S3.1, E20.7, E18.4  |
| V2-E2  | `scattergl` and `scatterpolargl` aliases; loss-aware import | P0  | S    | PC04                |
| V2-E3  | Tile maps: `scattermap`, `choroplethmap`, `densitymap`      | P0  | XL   | GEO9, PC22, ADR-027 |
| V2-E4  | Ternary subplot and `scatterternary`                        | P1  | L    | E11.6, PC23         |
| V2-E5  | Smith subplot and `scattersmith`                            | P2  | L    | PC24                |
| V2-E6  | Carpet family                                               | P2  | XL   | E11.7, PC25         |
| V2-E7  | Quiver and 2D streamline                                    | P1  | M    | E11.8–9, PC26       |
| V2-E8  | Dendrogram figure factory                                   | P2  | M    | E11.10, B:1050      |
| V2-E9  | Scatter-family attribute tail                               | P1  | M    | B:599-610           |
| V2-E10 | Bar, funnel, waterfall and pie attribute tail               | P1  | M    | —                   |
| V2-E11 | Cross-trace schema parity                                   | P1  | M    | —                   |
| V2-E12 | World calendars and display time zones                      | P1  | L    | E3, R11             |
| V2-E13 | Layout, axis, legend and colorbar parity                    | P1  | L    | S3.2, B:599-610     |
| V2-E14 | Math text                                                   | P2  | L    | PC13, P:599         |
| V2-E15 | 3D trace completeness                                       | P1  | M    | —                   |
| V2-E16 | Trace interaction polish                                    | P1  | M    | —                   |
| V2-E17 | Promote geo and graph to stable                             | P1  | L    | GEO2–10, G1–10      |
| V2-E18 | Express gaps                                                | P1  | M    | P:2155              |
| V2-E19 | Holochart-only extras                                       | P2  | L    | B:929-943           |

### V2-E1 — Plotly mock corpus runner and importer · P0 · L

Evidence: the 1.0 goal is "importer renders ≥ 80% of the plotly.js mock corpus" (`plan.md:72-77`);
`tools/mock-runner` does not exist. Without it, the ranking of V2-E9 to V2-E13 is guesswork.

- [x] Pin a Plotly.js version and vendor its mocks under a licence note.
- [x] A runner that imports each mock, records dropped attributes and unsupported traces, and
      renders a side-by-side page.
- [x] Publish the coverage percentage in the docs and gate regressions in CI.
- [x] Re-rank V2-E9 to V2-E13 from its report.

Acceptance: a published number, and a list of the top 20 dropped attributes by mock count.

**Status (2026-12-11).** [The runner](../../tools/mock-runner/README.md) vendors all 1,308 upstream
Plotly.js 4.1.1 image mocks. It uses the normal Holochart entry point with optional maps enabled,
reports schema diagnostics and uncaught browser errors, and produces a side-by-side page for a
selected mock. The [compatibility reference](../../apps/docs/reference/plotly-compat.md#figure-corpus)
has the results and top 20 dropped attributes. The GitHub job compares each mock with its own
baseline. Per-trace visual tolerance and playground integration remain in V3-W3.
The full local run and the pinned Playwright CI image agreed on all 1,308 classifications.
The new GitHub job and public docs deployment still need a hosted run.

**Pinned rerun (2026-12-12).** The first-frame baseline passed for all 1,308 mock IDs.
1,289 mocks reached a first frame and 1,020 did so without validation diagnostics. V3-W3
adds per-trace visual results from the same run and the local playground comparison.

**W5 order from the corpus.** V2-E13 (28 mocks), V2-E9 (20), V2-E11 (11), V2-E12 (7), then
V2-E10 (5). Count each mock once per story. V2-E13 covers dropped Cartesian-axis, legend and
colorbar inputs. The other counts match unknown attributes named by their stories and the
relevant trace families. A mock can count toward several stories. Attributes that validate but
draw incorrectly need visual review before they can be ranked by impact.

### V2-E2 — `scattergl` and `scatterpolargl` aliases; loss-aware import · P0 · S

Evidence: neither name is registered; `scattergl` appears only as template data
(`packages/themes/src/shared.ts:114`). Plotly figures using them lose those traces.

- [x] Register both as aliases of the GPU-drawn `scatter` and `scatterpolar`.
- [x] One warning per figure listing every dropped trace type and attribute.

Acceptance: a `scattergl` figure from Plotly's docs renders with no change to its JSON.

### V2-E3 — Tile maps: `scattermap`, `choroplethmap`, `densitymap` · P0 · XL · In progress (2026-12-08)

ADR-027 (accepted) chooses MapLibre as an optional peer with a DOM layer. Spike G measured
1M markers at 6.8 ms on an overlay canvas and found the nine-map context limit.

- [x] New package `@mk7s/holochart-traces-map` with `layout.map` and the three traces.
- [x] Two-way camera sync and `relayout` events in map coordinates (V2-B6). All three
      traces support hover. Scatter markers and choropleth regions support selection.
- [x] `densitymap` on a half-float render target, with a tested 8-bit fallback.
- [x] Style and tile-provider configuration with no default third-party request.
- [x] Accept legacy `*mapbox` trace names as aliases on `layout.map`.
- [x] Its own visual harness; a second WebGL library behaves differently under SwiftShader
      (B:925).
- [x] [First version limits](../../apps/docs/guides/tile-maps.md): Mercator only, `below` ordering not supported.

Acceptance: Plotly's tile-map documentation examples render, pan and hover.

The local suite covers raster-tile requests intercepted by a fixture, point, region and density
hover, scatter and choropleth selection, both density paths, camera updates, bounded tile
readiness, context disposal and repeated mixed dashboards. The full Plotly example set and
public provider network checks remain open.

**Published types (2026-12-11).** The map package uses inline references for its private
MapLibre types. The only change to the shipped declaration is the removal of the bare
`maplibre-gl` import that caused `TS2882`. Both JavaScript builds are byte-for-byte identical,
and API reports are current. The strict Bundler and Node16 fixtures compile with `skipLibCheck`
disabled. The installed map package cannot resolve `maplibre-gl` in those fixtures. All 19
tarballs passed package lint, and all eight tile-map browser tests passed in Chromium. The map
ESM bundle measures 135.76 kB gzipped against its 142 kB budget.

Scoped `pnpm verify` passed for both fixes, and the four map unit tests passed in a direct run.
The standard package suite passed 11 of 12 checks. Next.js webpack reached its 110-second build
limit twice. The isolated case passed with a temporary 210-second subprocess limit. Both strict
TypeScript fixtures also passed against the final map tarball.

**Plotly example audit (2026-12-11).** `scattermap` and `densitymap` now accept numeric-string
coordinates, and density weights use the same conversion. Blank or invalid coordinates remain
gaps. The basic Montreal scatter example drew and panned in Chromium and emitted its numeric
longitude and latitude on hover. All eight local tests passed in Chromium, Firefox and WebKit
with mixed numeric and string inputs, including both density render paths. The map bundle
measures 135.75 kB gzipped. The existing core + scatter and basic budget failures stayed at
296 and 223 bytes over, respectively.
[Scatter tutorial](https://plotly.com/javascript/scatter-tile-maps/),
[density tutorial](https://plotly.com/javascript/tile-density-heatmaps/),
[choropleth tutorial](https://plotly.com/javascript/tile-county-choropleth/),
[tile layers](https://plotly.com/javascript/tile-map-layers/).

**Density hover (2026-12-11).** Density samples can be hovered in the map viewport on both the
float and RGBA8 render paths. Hover events and templates expose the original sample index,
numeric coordinates and the supplied weight. The search indexes points in Mercator and ranks
candidates in CSS pixels with the current camera. It checks each sample directly when the search
crosses the horizon. All nine map tests passed in Chromium, Firefox and WebKit, covering both
render paths, the legacy alias, pitched camera updates, templates and restyling a sample.
Six map unit tests and both strict pack-and-install TypeScript fixtures passed. The map ESM
bundle measures 136.57 kB gzipped against its 142 kB budget. The core + scatter and basic budget
overages remain 296 and 223 bytes. [Plotly density hover](https://github.com/plotly/plotly.js/blob/master/src/traces/densitymap/hover.js).

The broader Chromium interaction run at the density-hover revision finished with 669 passes
and two skips. One graph-worker case timed out while Playwright initialized its browser context
and passed when rerun alone.

**URL-backed GeoJSON (2026-12-11).** Choropleth maps load GeoJSON Feature and FeatureCollection
URLs through the chart's readiness pipeline. Replacing a source cancels the old request.
Failed or timed-out requests leave the map usable. Untrusted figures apply the existing
GeoJSON origin policy before loading a URL. Plotly's Basic Tile example loaded its published
GeoJSON in Chromium, reported the expected hover values for New York, Massachusetts and
Vermont, and panned without fetching the polygons again.
[Choropleth examples](https://plotly.com/javascript/tile-county-choropleth/).

Scoped verification, six map unit tests and both packed TypeScript fixtures passed. All 14 map
scenarios passed in Chromium, Firefox and WebKit, including targeted reruns with the local
raster fixture's tile fade disabled so the pixel check samples the finished tile. The map ESM
bundle measures 137.10 kB gzipped against its 142 kB budget. The core + scatter and basic budget
overages remain 296 and 223 bytes.

**Named basemaps (2026-12-11).** The 13 CARTO and ArcGIS aliases resolve when selected explicitly.
The app supplies the provider credentials through the optional map entry point. Credentials stay
outside figures, and the default and untrusted maps still make no provider requests. All 16 map
scenarios passed in Chromium, Firefox and WebKit. The provider fixtures verified style and tile
requests, credential scoping and attribution. Plotly's Dark Tile example rendered its state
polygons, reported Oklahoma's hover value and panned in Chromium with a fixture CARTO response.
Authenticated live checks are waiting for a CARTO Basemaps key and an ArcGIS Basemap Styles token.
[CARTO Basemaps API keys](https://www.carto.com/basemaps/apikey/).
[ArcGIS Basemap Styles](https://developers.arcgis.com/documentation/mapping-and-location-services/mapping/basemaps/arcgis-styles/).

Scoped verification, nine map unit tests and both packed TypeScript fixtures passed. The Chromium
bundle suite had 81 passes and one skip. The map ESM bundle measures 137.84 kB gzipped against its 142 kB budget.
The core + scatter and basic budget overages remain 296 and 223 bytes.

**Scatter polygon fills (2026-12-11).** `scattermap` and `scattermapbox` close paths with
`fill: 'toself'` and use `fillcolor` or a half-transparent line or marker color. Each path
between gaps becomes its own polygon. `connectgaps` joins both the line and fill across
missing samples, and paths respect the antimeridian break. Both documented scatter fill
examples rendered, panned and reported vertex hover in Chromium using fixture tiles.
[Filled Area on Tile Maps](https://plotly.com/javascript/filled-area-on-map/).

All 18 map scenarios passed in Chromium, Firefox and WebKit, including gap handling, restyling,
and vertex hover after panning. Scoped verification, nine map unit tests and both packed
TypeScript resolutions passed. The map ESM bundle measures 138.23 kB gzipped against its 142 kB
budget. Core + scatter and basic remain 296 and 223 bytes over their budgets, respectively.

**Per-sample density radii (2026-12-11).** `densitymap` and `densitymapbox` accept a shared
radius or a radius array in CSS pixels. Each array entry follows its original sample index
when a coordinate or weight is skipped. A missing, invalid or nonpositive radius makes that
sample contribute no density. Both render paths handle scalar and typed-array restyles.
The Light Tile density traces drew their shared 50 px and varied `[50, 100, 10]` footprints
in Chromium using a fixture CARTO response. The 100 px sample extended beyond the 50 px
comparison, reported its coordinates on hover and panned with the basemap.

All 20 map scenarios passed in Chromium, Firefox and WebKit. Scoped verification, nine map
unit tests and the Bundler and Node16 packed TypeScript checks passed. The map ESM bundle
measures 138,575 bytes gzipped against its 142,000-byte budget. Core + scatter and basic remain
296 and 223 bytes over their budgets, respectively.

**Tile-map colorbars (2026-12-11).** Density maps and choropleth maps use the standard colorbar
and show it by default. `showscale: false` hides one trace's bar. Density bars describe
accumulated weight from zero to the trace's render maximum. Choropleth bars use the range of
the rendered regions, including regions fetched from GeoJSON URLs, with `zmin` and `zmax`
available as overrides. The browser fixtures cover two independently placed density bars,
reversal, bounds changes, and margin expansion after the GeoJSON arrives.
The documented Light Tile example drew both bars with their configured placement and separate
domains in Chromium using a fixture CARTO response.

All 22 map scenarios passed in Chromium, Firefox and WebKit. The shared colorbar visual checks
had 33 passes and two skips. The runtime, map and colorbar unit checks passed all 1,323 tests.
The corrected scope passed formatting, lint, and workspace and tooling typechecks. The
verification rerun passed 230 of 231 related tests. The core production-description build
timed out under load and passed when rerun on its own.
Package lint passed for all 19 tarballs. The strict Bundler and Node16 fixtures accepted the
new trace attributes. The standard package run passed nine of twelve cases. The remaining
Webpack, Next Webpack and PowerPoint cases passed separately in pinned Chromium after build
and download issues in the combined run. All 11 repeated interaction cases passed against the
finished bundle. The full Chromium interaction rerun finished with 670 passes and two skips.

The map ESM bundle measures 139,962 bytes gzipped against a 142,000-byte budget. The
core + scatter entry is 296 bytes over budget. The basic entry is 228 bytes over budget, up
five bytes from the preceding build.

**Shared tile-map color axes (2026-12-11).** Density and choropleth traces and their legacy
aliases can link to the same layout color axis. The axis supplies the shared palette,
bounds and single colorbar. Density applies the lower bound after accumulating the samples.
The browser fixtures cover an automatic range edit, explicit bounds, reversal and hiding the
bar. They also verify a scatter marker linked to the same axis changes color when a map's
data extends the range. Chromium and Firefox passed all 24 map cases. WebKit passed 23, with
the scatter-polygon case passing on its own after a page reload interrupted the suite run.
The final density shader passed all eight relevant cases in each browser. The nine colorbar
visual baselines passed. Scoped verification passed formatting, lint, workspace and tooling
typechecks, and all 3,868 related unit tests. Both strict packed TypeScript resolutions
accepted the four linked map trace types with the optional MapLibre peer absent. Package
lint and the API check passed.
The standard package suite passed ten of twelve cases. Webpack passed on its own with a
longer build timeout. The installed Share menu's PowerPoint download passed in pinned Chromium
after the host run canceled the download.

The map bundle measures 141,780 bytes gzipped against its 142,000-byte budget. The full
ESM bundle retains the required 3% working room. Core + scatter and basic were already over
budget and now exceed their limits by 367 and 305 bytes, respectively.

[Density examples](https://plotly.com/javascript/tile-density-heatmaps/).

**GeoJSON layout layers (2026-12-11).** Map layouts accept inline GeoJSON and HTTP(S) GeoJSON
sources with circle, line, fill and symbol styling. Layout layers follow the map camera and
honor visibility, zoom limits, opacity, attribution and ordering within the basemap.
Symbol layers use the basemap's sprites or a local default marker. Raster layers accept WMS
bounding-box templates alongside XYZ tiles. Untrusted figures draw inline GeoJSON and skip
remote layout sources. All 27 map cases passed in each of Chromium, Firefox and WebKit,
including the four GeoJSON layer types, panning, zoom limits, a live visibility edit, and WMS
bounding-box substitution. The Chromium bundle suite had 81 passes and one skip. All four
packed Node and TypeScript checks passed. Scoped verification passed, including 21 related unit
tests. The 12 bundle-policy tests, API reports, configuration schema and docs checks also passed.
[Plotly layer reference](https://plotly.com/javascript/reference/layout/map/).

The map ESM bundle measures 141,822 bytes gzipped against its 142,000-byte budget. The optional
layout-layer chunk measures 1,838 bytes against its new 2,100-byte budget. Core + scatter and
basic remain over budget by 367 and 305 bytes, respectively.

**Tile-map selection (2026-12-12).** Box and lasso gestures select scatter markers and
choropleth regions, including their legacy aliases. Choropleth selection uses the center of the
largest polygon and reports the original location index, longitude, latitude and region value.
`selectedpoints`, `selected.marker` and `unselected.marker` control selection styling. An empty
selection applies the unselected style to every mark. MapLibre's renderer and basemap styles
load when a map opens. The tile-map ESM entry measures 140,945 bytes gzipped against its
142,000-byte budget, and the lazy renderer measures 2,487 bytes against 2,800. Core + scatter
and basic remain over budget by 367 and 305 bytes, respectively.
[Plotly choroplethmap reference](https://plotly.com/javascript/reference/choroplethmap/).

All 30 map cases passed in each of Chromium, Firefox and WebKit. The Chromium bundle suite
passed 81 cases with one skip. The interaction suite had 665 first-pass successes, five 3D
worker tests that passed on retry, and two skips. Scoped verification, the 24 map and
bundle-policy unit tests, API reports, docs and schema checks, and lint for all 19 packed
packages passed. The packed webpack and Next webpack fixtures passed in isolation with a
210-second subprocess limit after reaching the default 110-second limit. Pinned Chromium
downloaded and validated the packed Share-menu PowerPoint after the host run canceled it.

**Tile-map image export (2026-12-12).** Browser exports redraw the basemap and trace marks
at the requested size and scale with the settled camera. They include provider attribution
and the tiles available at the readiness deadline. SVG and PDF use a raster basemap layer.
All 32 map cases passed in each of Chromium, Firefox and WebKit. The export fixtures cover
a resized PNG with visible attribution, a transparent SVG, context cleanup and a tile that
never settles. A separate PDF probe verified the panned marker, basemap and attribution in
the rendered page. The 15 export interaction cases, 33 visual checks and 68 focused unit
tests passed. Scoped verification passed all 3,881 related tests after generating the MCP
docs fixture. The API reports and all 19 package lint checks passed. The bundle run passed
79 cases and skipped one. The controls and Plotly alias cases passed in isolation.

The map entry measures 140,873 bytes gzipped against its 142,000-byte budget. Attribution
adds a 419-byte export-only chunk against a 750-byte budget. The classic script and both
export companions stay within budget. The two existing size failures are now 46 bytes over
for core + scatter and 15 bytes over for basic.

**Mixed dashboards (2026-12-12).** A cold fixture repeatedly mounts four tile-map viewports
and two Cartesian charts on one shared renderer. Six mount, update and destroy cycles return
the managed context count to zero each time. The final two-viewport map export uses the
remaining two slots in the seven-context budget and releases them after capture. Chromium,
Firefox and WebKit pass the fixture, including pixel checks for both map viewports, a
Cartesian chart and the exported image. All 33 map cases passed in Chromium, and scoped
verification passed.

**Scatter-map marker colors (2026-12-12).** Scatter maps accept numeric color arrays,
numeric strings from CSV and typed arrays, alongside ordinary CSS colors. Markers honor
explicit color bounds, reversed scales, local colorbars and shared layout color axes. The
published precipitation example drew its 10,000 samples and colorbar in Chromium with a
fixture CARTO style. The same figure reported a sample on hover and emitted a camera update
when panned. The numeric marker tests passed in Chromium, Firefox and WebKit.

The Chromium sweep passed 34 of 35 cases. The shared color-axis case passed on an isolated
rerun after the browser harness reloaded. Scoped verification, both strict TypeScript
consumers, all 19 package lint checks and the API report check passed.

The map entry measures 141,296 bytes gzipped against its 142,000-byte budget. The existing
core + scatter and basic budget overages remain 46 and 15 bytes.

**Scatter-map icons and labels (2026-12-12).** `scattermap` and `scattermapbox` accept names
from the local Maki 8.2 icon set and draw `text` in screen space with the configured
`textposition` and `textfont`. The Plotly symbol example drew all three icons and labels with
a fixture CARTO basemap, reported their coordinates on hover, panned, and exported all three
labels as editable SVG text. The full Chromium map suite passed 37 cases. Firefox and WebKit
passed both new cases. Scoped verification passed 4,879 related unit tests. All 12 packed
package cases, all 19 package lint checks and the API report check passed.
[Plotly scatter tile-map examples](https://plotly.com/javascript/scatter-tile-maps/).

The full Chromium interaction run passed 669 cases and skipped two. One Sankey timing case
exceeded its 600 ms resume window by 28 ms. All three Sankey flow cases passed in the isolated
rerun.

All 51 bundle size checks passed. The map entry measures 141,855 bytes gzipped against its
142,000-byte budget. Label and icon drawing loads on demand and measures 12,468 bytes.
The separate 56,872-byte icon catalogue loads when a named icon is requested. Core + scatter
and basic are back under budget.

**Example audit (2026-12-12).** With fixture tiles, the 178 airline routes rendered,
panned and reported endpoint hover. The 23,412-sample earthquake density example rendered and
panned with hover disabled by the figure. The custom Positron density example rendered, panned
and reported sample hover. The 19,282 meteorites now draw in seven distinct default colors.
Scatter marks draw above density and choropleth layers. The Streets example verified that the
purple marker draws above Alabama and reports hover at its location. The final Chromium map
suite passed 38 cases, with the mixed-trace case also passing in Firefox and WebKit. Scoped
verification, both strict TypeScript consumer checks, and all 51 size checks passed. The map
entry measures 141,935 bytes gzipped against its 142,000-byte budget.
[Scatter examples](https://plotly.com/javascript/scatter-tile-maps/),
[density examples](https://plotly.com/javascript/tile-density-heatmaps/),
[choropleth examples](https://plotly.com/javascript/tile-county-choropleth/).

The OpenStreetMap, USGS, USGS plus WMS, and Dark Tiles examples rendered, panned and hovered
with fixture tiles. Live OpenStreetMap and USGS tile requests returned images, and the WMS
fixture received numeric bounding boxes. The published Canadian reflectivity layer
`RADAR_1KM_RDBR` returned `InvalidLayersParameter`. The provider's current rain layer
`RADAR_1KM_RRAI` returned a PNG from the same bounding box. The example's radar placement
above the marks remains outside ADR-027's first-version layering. Authenticated CARTO and
ArcGIS checks still need credentials.
[Tile-layer examples](https://plotly.com/javascript/tile-map-layers/),
[GeoMet radar layers](https://eccc-msc.github.io/open-data/msc-data/obs_radar/readme_radar_geomet_en/).

### V2-E4 — Ternary subplot and `scatterternary` · P1 · L

- [ ] `layout.ternary` with a/b/c axes on the polar subplot's pattern; depends on V2-B5, V2-B6.
- [ ] `scatterternary` reusing scatter modes; Express `scatterTernary`, `lineTernary`.

Acceptance: Plotly's soil-triangle example renders with hover and zoom.

### V2-E5, V2-E6, V2-E8, V2-E14, V2-E19 — P2 catalogue items

| ID     | Scope                                                                                                                           | Start when                                     |
| ------ | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| V2-E5  | `layout.smith`, `scattersmith`                                                                                                  | V2-E4 has shipped its subplot scaffolding      |
| V2-E6  | `carpet`, `scattercarpet`, `contourcarpet`                                                                                      | V2-E1 shows real demand in the corpus          |
| V2-E8  | `ff.dendrogram` on the graph package's dendrogram layout                                                                        | V2-E17 has stabilised the graph package        |
| V2-E14 | LaTeX in titles, ticks and annotations, as a lazy chunk                                                                         | V2-D1 text emitter exists, so math exports too |
| V2-E19 | Mesh loaders (STL, OBJ, PLY, glTF), beeswarm, adaptive bins, extruded candles, city treemap, animated streamtube flow, 3D gauge | V2-E1 corpus gate is met (decision 7)          |

### V2-E7 — Quiver and 2D streamline · P1 · M

Evidence: both are on the "after 1.0" list (B:929); cone and streamtube already hold the vector
maths. PC:13-15 notes Plotly gained a native `quiver` trace.

- [ ] An instanced arrow primitive; `quiver` trace matching Plotly's attributes.
- [ ] `ff.streamline` in Express.

Acceptance: Plotly's quiver examples render unchanged.

### V2-E9 — Scatter-family attribute tail · P1 · M

The original audit flagged `marker.gradient`, `marker.angleref`, `marker.standoff`,
`line.backoff`, `scattermode: 'group'`, `cliponaxis`, `xhoverformat` and `yhoverformat`.
Several gaps also affect `scattergeo`, `scatterpolar` and `splom`.

- [ ] Implement once in the shared marker and line code; enable in all four traces.
- [ ] `scatterpolar` `fillpattern`; `scattergeo` `marker.line.dash`.

Acceptance: the V2-E1 report shows none of these attributes dropped.

**Geographic marker directions (2026-12-13).** `scattergeo` accepts `marker.angleref: 'up' |
'north' | 'previous'`. Geographic north follows the current projection. The previous-point
reference uses the incoming great-circle course and hides the first marker in each run. The
change lives in the optional geo package. It clears all diagnostics from four pinned
`scattergeo` fixtures and removes the geo `marker.angleref` diagnostic from three mixed
fixtures. The Cartesian, polar and scatterplot-matrix cases remain open.
[Scattergeo guide](../../apps/docs/charts/maps/scattergeo.md#routes-on-a-flat-map)

The 1,308-fixture corpus passed the regression gate with 1,030 clean first frames. Chromium,
Firefox and WebKit verified that markers follow the incoming course across straight segments
and restart after gaps. All ten scattergeo visual checks, six geo bundle checks, 130 size gates
and 275 scoped unit tests passed. The geo add-on measures 137,351 of 140,000 bytes gzipped.
[Plotly compatibility report](../../apps/docs/reference/plotly-compat.md#figure-corpus)

Chromium passed 726 interaction checks on the first run and skipped two. All seven initial
failures passed on replay. The graph export pending-state assertion passed one of four isolated
replays and also failed on the base commit during V2-E13.

**Geographic marker standoff (2026-12-13).** `scattergeo` accepts a fixed or per-point pixel
distance back from the data anchor. The marker follows that offset through zoom, including
when its angle follows projected north or the preceding point. The three mixed standoff
fixtures now recognize the geo attribute. They still exercise open work in other trace families.
[Scattergeo guide](../../apps/docs/charts/maps/scattergeo.md#routes-on-a-flat-map)

The 1,308-fixture regression gate passed with 1,030 clean first frames. Chromium, Firefox and
WebKit verified the same screen-pixel offset before and after zoom. All ten scattergeo visual
checks, six geo bundle checks, 130 size gates and 276 scoped unit tests passed. The geo add-on
measures 137,531 of 140,000 bytes gzipped.
[Plotly compatibility report](../../apps/docs/reference/plotly-compat.md#figure-corpus)

Chromium passed 733 interaction checks and skipped two. The graph-image export assertion
was the sole first-pass failure and passed one of four replays. The
[V2-A3 follow-up](#v2-a3--close-the-open-ship-backlog-residue--p0--l---partly-done-2026-12-13)
controls when that test's pending layout can finish.

### V2-E10 — Bar, funnel, waterfall and pie attribute tail · P1 · M

Evidence: bar `cliponaxis: false` "is not drawn yet" (`bar/attributes.ts:240`);
`marker.pattern.path` missing on bar and pie; funnel and waterfall lack `marker.pattern` and
hover formats (`funnel/attributes.ts:8`, `waterfall/attributes.ts:9`); pie lacks `automargin` and
per-slice legend attributes (`pie/attributes.ts:7`); error-bar `traceref` has no effect.

- [ ] Each attribute implemented or marked compatibility-only (V2-B7).
- [x] Remove deferral notes that are already stale (`bar` `marker.colorbar`, pie `uniformtext`).

Acceptance: as V2-E9.

### V2-E11 — Cross-trace schema parity · P1 · M

Evidence: absent in every trace package: `hovertemplatefallback`, `texttemplatefallback`, font
`variant`/`textcase`/`lineposition`/`shadow`. `parcoords` lacks `line.coloraxis`; `table` lacks
rich text in cells.

- [ ] Template fallbacks in core's template engine, then one schema change per trace.
- [ ] Font variants in the SDF text path.

Acceptance: generated types match Plotly's schema for these attributes on all 40 traces.

### V2-E12 — World calendars and display time zones · P1 · L

Evidence: "reserved for world calendars (plan E3) and currently yield `undefined`"
(`packages/core/src/data/dates.ts:129-131`); `xcalendar` and friends are deferred in histogram,
box, heatmap, contour, surface, mesh3d and isosurface. No `timezone` reference exists in
`packages/core/src`.

- [ ] Calendars as a lazy chunk, registered like locales.
- [ ] A display time zone on date axes, with DST-correct ticks and hover.

Acceptance: a figure with `xcalendar: 'persian'` and a named time zone formats both correctly.

### V2-E13 — Layout, axis, legend and colorbar parity · P1 · L

The original audit flagged `insiderange`, `tickson`, `labelalias`, `ticklabelindex`,
`hoversubplots` and `minreducedwidth`. B:599-610 also flagged `tickmode: 'sync'`,
colorbar `tickformatstops` and minor ticks, legend `grouped+reversed` and `maxItemWidth`,
`layer: below traces` tick labels, `unhover` payloads, hierarchy clicks without a DOM event,
animation of dates and categories.

- [ ] Rank by V2-E1; build in corpus order.
- [ ] Hierarchy `level` transitions through `animate` and `react` (sunburst, treemap, icicle).

Acceptance: the top 20 dropped layout attributes in the V2-E1 report are implemented.

**Inside ranges (2026-12-13).** The eight pinned fixtures that use `insiderange` now accept
the attribute. Six render without diagnostics. The two remaining fixtures set a horizontal
axis's `side` to `'left'` or `'right'`. The full corpus passed its regression gate and reached
1,026 clean first frames. The six improved fixtures now have a clean baseline.
[Plotly compatibility report](../../apps/docs/reference/plotly-compat.md#figure-corpus)

Chromium, Firefox and WebKit verified that wider inside labels reserve more space, the padding
follows the label side and a supplied range takes precedence. Unit tests include reversed
ranges, a limit on the padded range and linked axes. Matched-axis layout and interaction load
through the optional range module.

The Chromium visual inventory passed 972 checks with 105 skips after rerunning 24 first-pass
failures in a fresh sandbox. Chromium passed 123 bundle checks with one skip. All 130 size
gates passed. The main classic script is 712,493 bytes gzipped against its 712,500-byte limit.
Core plus scatter is 163,680 of 163,750 bytes, and the basic ESM entry is 256,971 of 257,000
bytes. The API report and the documentation lint passed.

The Chromium interaction inventory passed 732 checks with two skips after all 15 first-pass
failures passed in a fresh sandbox. The graph export test's pending-state assertion also
failed on the base commit during an isolated replay.

`pnpm verify` passed all 6,052 unit tests. The validation property test now copies figures
with less overhead. Its isolated replay with the original seed passed all six tests in
42 seconds after the initial run exceeded the per-test limit.

**Minor-tick labels (2026-12-13).** The `ticklabelindex` prototype passed 125 focused tests
and cleared all diagnostics in its six pinned fixtures. Sharing the date-format logic saved
76 bytes in the main classic script and 129 bytes in Basic ESM. The prototype still measured
712,844 of 712,500 bytes in classic and 257,342 of 257,000 in Basic ESM. The prototype is
saved as a local patch. The [PL-R4 legend split](backlog-performance.md#pl-r4--components-loaded-when-the-figure-uses-them--p1--m)
freed 5,142 classic bytes and 2,493 Basic ESM bytes.

**Minor-tick label draft (2026-12-14).** The draft on `codex-minor-tick-labels` matched
Plotly's label text and anchor values in 25 cases. All six pinned fixtures cleared their
diagnostics, bringing the trial run to 1,036 clean first frames out of 1,308. The relayout
and SVG check passed in Chromium, Firefox and WebKit. The classic entry measured 707,648
bytes gzipped. The Share companion exceeded its 23,000-byte cap by 2 bytes, and the
schema-generator test found a mismatch in the inferred and generated `ticklabelindex`
input types. The draft is awaiting both fixes.

`tickson` also appears in six pinned Cartesian fixtures. The remaining corpus-ranked layout
attributes and hierarchy transitions are open.

### V2-E15 — 3D trace completeness · P1 · M

Evidence: isosurface `contour` missing (`isosurface/index.ts:20`); surface `refineData` and
highlight-line projections (`surface/index.ts:26`); cone `material` (`cone/attributes.ts:8`).
Globe markers are not depth-tested and the globe has no perspective, tilt or lighting attributes
(ADR-028:100-123).

- [ ] Each attribute above; globe depth test.

Acceptance: `isosurface` moves from partial to full in the chart-type table.

### V2-E16 — Trace interaction polish · P1 · M

Evidence: sankey has no `node.hoverlabel`, `link.hoverlabel` or box/lasso grouping
(`sankey/index.ts:10`); violin's hovered-value line "is not drawn here" (`violin/hover.ts:6`);
parcats lacks band and path strokes and drag transitions (`parcats/index.ts:9`); `histogram2d`
has no selection.

- [ ] Each item above, with an interaction spec.

Acceptance: `sankey` and `parcats` move from partial to full.

### V2-E17 — Promote geo and graph to stable · P1 · L

Evidence: both packages are opt-in and experimental; GEO2–GEO8 residue (B:705-861), GEO10's 25
missing baselines, and the G1–G10 left-open lists (B:991-1167) are open; the graph layout worker
is off by default; `graph3d` has no animated layout, worker or LOD (ADR-029:126). 50m
reprojection costs 89–95 ms per frame against 2.3 ms for the shader path (spike F).

- [ ] Close the residue lists; CI baselines for both packages.
- [ ] Shader projection for flat maps if rotation at 50m must be smooth (ADR-025's condition).
- [ ] Graph worker on the shared host (V2-B2); `graph3d` animated layout.
- [x] Modebar buttons for geo and 3D (V2-F3).

Acceptance: both packages drop `@experimental` from their public traces.

### V2-E18 — Express gaps · P1 · M

Evidence: wide-form data is "the biggest Express gap" (B:599-610, `plan.md:2155`); no ternary or
tile-map builders; `ff` holds only `distplot`; "rolling: center is not supported with a time-span
window", "ewm: sum is not implemented with adjust=false" (`express/src/stats/window.ts:187, 381`);
"imshow: binaryFormat … is not supported" (`express/src/charts/imshow.ts:444`).

- [x] Wide-form input across the cartesian builders (BW-32).
- [ ] Builders for each new family in this track as it lands.
- [ ] The three thrown limits above.

Acceptance: plotly.express documentation examples that use wide-form data port line for line.

---

## Track F: interaction, theming and accessibility

| ID    | Item                                                 | Pri | Size | Prior ID      |
| ----- | ---------------------------------------------------- | --- | ---- | ------------- |
| V2-F1 | Editable mode                                        | P1  | L    | E6.7          |
| V2-F2 | Linked charts                                        | P1  | M    | —             |
| V2-F3 | Modebar and event completeness                       | P1  | M    | —             |
| V2-F4 | Shape legend entries; new and active selection style | P1  | S    | B:599-610     |
| V2-F5 | Keyboard reach for every trace and every build       | P0  | M    | S2.14 residue |
| V2-F6 | Theme tokens and automatic colour scheme             | P1  | M    | E8.4          |
| V2-F7 | Right-to-left layouts and reviewed translations      | P1  | L    | S2.15 residue |

### V2-F1 — Editable mode · P1 · L · ✅ Verified locally (2026-12-13)

- [x] Draggable legends and shared colorbars, emitting `relayout`. Trace-owned colorbars emit
      `restyle` for edits to the trace.
- [x] In-place editing of title, axis titles, legend text and annotation text through a DOM
      overlay that keeps the DOM mirror in step.
- [x] Keyboard equivalents for every drag.

Acceptance: every `config.edits` flag changes behaviour and has an interaction spec.

**Implementation (2026-12-13).** The optional DOM controls edit figure titles, Cartesian axis
titles, annotation text, legend trace names and colorbar titles. Legend and colorbar positions
can be dragged or nudged. Keyboard handles cover annotation anchors and tails, shape movement,
line endpoints and box resize. Chromium, Firefox and WebKit each passed nine focused checks,
including pointer and keyboard entry, saving and cancellation, the flag opt-out, and updates
to the accessible figure and axis descriptions.

Scoped verification passed 5,879 unit tests. Thirteen focused unit checks also passed for
stale drafts, queued nudges, drag cancellation, and figure-update paths. All 129 size
gates and 37 API reports passed. With level-9 gzip on Node 22, Basic measures 256,944 bytes
against its existing 257,000-byte limit. The on-demand editor is 3,185 bytes, and the 2D
classic bundle is 710,515 bytes against its existing 712,500-byte limit.

Chromium passed 117 bundle checks with one native clipboard skip and 18 visual comparisons.
The complete interaction inventory had 727 first-pass results, two opt-in skips and four
cases that passed on isolated replay.

All coverage floors passed with 9,867 unit tests, one expected failure and two skips.
Components measured 81.50% lines, 80.53% functions, 70.29% branches and 78.65% statements.
This run excluded the Beyond Plotly inventory test file after reproducing its existing
Mapbox-alias mismatch on the parent revision. The catalogue correction is tracked in V3-C1.

### V2-F2 — Linked charts · P1 · M · 🟡 Linked charts verified, 60 fps target open (2026-12-13)

The earlier dashboard guide covered shared rendering. Linking two `Chart` instances required
application code. Plotly's `hoversubplots` links panels inside one figure.

- [x] A `linkCharts` helper: shared hover, shared selection by `ids` or `customdata`, shared
      axis ranges.
- [x] Crossfilter example with four charts; works with the shared renderer.

Acceptance: brushing one chart filters three others at 60 fps on 100k rows.

**Linked charts (2026-12-13).** `@mk7s/holochart/link` links pointer hover, settled axis ranges
and selected rows by `ids` or scalar `customdata`. Chromium, Firefox and WebKit each passed
the four interaction checks for reordered row keys, concurrent range updates, hover clearing,
disconnect and live crossfiltering. The helper adds 1.93 kB gzipped as a separate import, and
all 125 size gates and 37 API reports passed. The installed-package suite passed all 18 checks,
and the Chromium bundle suite passed 114 checks with one clipboard skip. Scoped verification
passed 3,927 unit tests. Chromium also passed the three tile-map selection cases and the four
scatterplot matrix cases, including box and lasso selection shared across its cells.
The full Chromium interaction inventory had 720 passes and two opt-in skips. The packaged
graph worker check passed twice on a fresh sandbox after hot reload split its test and chart
imports into two instances of the same module.
The [dashboard guide](../../apps/docs/guides/dashboards.md#link-separate-charts) embeds a four-chart
example that filters three summaries while brushing 100,000 orders with one renderer.
The production guide shows its poster with JavaScript disabled and draws four live charts
with scripts enabled. The StackBlitz handoff requires the release that includes the new subpath.

In local headless Chromium on a Radeon RX 9070 XT at 760 × 520, three live drags measured
51.3, 55.7 and 53.3 fps with idle animation frames at 60 fps. All three summaries updated
during each drag, then converged on 39,389 selected orders on release. The initial
point-enumerating preview measured 24.1 fps at 920 × 640. A geometry-only pilot at the same size
measured 44.3 fps. The new `selectionpreview` event provides the geometry without constructing
point records during the drag when no `selecting` listener is present. A replay of the final
build alongside the browser test suite measured 47.0, 46.3 and 50.6 fps at 760 × 520, with the
same 39,389 rows on release. A CPU profile sampled more time in the chart update pipeline
than in scanning and aggregating the selected rows. The 60 fps target remains open.

### V2-F3 — Modebar and event completeness · P1 · M · ✅ Verified locally (2026-12-13)

The scene, geo and tile-map packages register their own modebar groups. The remaining event and
modebar aliases have focused coverage in Chromium, Firefox and WebKit.

- [x] 3D scene and geo map buttons, registered by the packages that own the subplots (BW-33).
- [x] Tile-map zoom and reset buttons on V2-E3 subplots, including legacy Mapbox names.
- [x] The missing events, with `plotly_*` aliases.

Acceptance: only `sendDataToCloud` and `editInChartStudio` remain in the unsupported set.

**Tile-map controls (2026-12-13).** Zoom in and out move each visible map by one zoom level
in one GUI `relayout`. Reset restores each map's initial center, zoom, bearing and pitch.
The standard and legacy control names work with the existing modebar configuration. Chromium
passed all 45 map cases. Firefox and WebKit each passed eight focused cases, including both
control tests. Five scatter-map fixtures matched their previous screen and exported PNG pixels.
Scatter-map drawing now loads at first use. The initial map bundle measures 140.77 kB of
142 kB and the new view measures 2.13 kB of 2.35 kB. All 126 size gates and 37 API reports passed.
[Plotly MapLibre migration guide](https://plotly.com/javascript/maplibre-migration/).

**Event and modebar coverage (2026-12-13).** Chart mounting, container autosize, `react`,
combined trace and layout updates, and image export expose `plotly_*` aliases. Editable shape
clicks expose the shape index, input shape, defaulted shape and initiating event. Captured
annotation clicks also carry the browser event. The view controls support the legacy hover
names and camera resets. Sankey can restore the initial node positions and groups. Only
`sendDataToCloud` and `editInChartStudio` remain unsupported.

Twenty focused Chromium interactions passed, Firefox and WebKit each passed the three click
and Sankey cases, and eight Chromium visual fixtures matched their baselines. The classic
Sankey view loads once on first use. PNG export matched ESM, and the inlined browser bundle also
exported PNG without fetching the companion. Node 22 passed all 127 size gates and all 37 API
reports. The classic main script measures 707.40 kB of 712.5 kB, the Sankey companion 13.13 kB
of 13.5 kB, and the raster companion 2,981 bytes of 3,000. When measured with Node 26's gzip,
core plus scatter is 20 bytes over its 163,750-byte cap. The CI size job uses Node 22, where
the same artifact measures 163.51 kB.

`pnpm verify` passed 3,971 unit tests, type checking and lint. Chromium passed all 722 runnable
interaction cases after retries and isolated replay, with two opt-in skips. Eight cold-render
tests ran while the classic script was being rebuilt and passed once the new artifact was ready.
The bundle suite passed 115 cases after three isolated reruns, with one native clipboard skip.
All 18 installed-package cases and lint for all 19 tarballs passed. Docs lint passed.

### V2-F4 — Shape legend entries; new and active selection style · P1 · S

- [x] Draw shape legend entries and add both selection style containers. The
      [shape legends and selections example](../../examples/legends/shape-selections.ts) shows
      grouped entries, the drag outline, and the active fill.

Acceptance: the attributes render as in Plotly's shape and selection examples.

### V2-F5 — Keyboard reach for every trace and every build · P0 · M · 🟡 Partly done (2026-12-13)

- [x] Cell stops for `table` in ESM and the script-tag build.
- [x] Sample stops for `splom` in ESM and the script-tag build.
- [x] Depth-plane stops for `isosurface` and `volume` in ESM and the script-tag 3D add-on.
- [x] Tube stops for `streamtube` in ESM and the script-tag 3D add-on.
- [x] Vertex and triangle stops for `mesh3d` in ESM and the script-tag 3D add-on.
- [x] Grid-point stops for `surface` in ESM and the script-tag 3D add-on.
- [x] Vector stops for `cone` in ESM and the script-tag 3D add-on.
- [x] Bar stops for `bar3d` in ESM and the script-tag 3D add-on.
- [x] Pixel stops for `image` in ESM and the script-tag build.
- [x] A value and gauge stop for `indicator` in ESM and the script-tag build.
- [x] Tile-map stops for `scattermap`, `choroplethmap`, `densitymap` and their legacy names.
- [x] Load the existing 2D trace stops on demand in the script-tag build.
- [x] Extend the axe sample across chart families and check every reported violation.
- [ ] A screen-reader pass with VoiceOver and NVDA, recorded like the browser checklist.

**Classic keyboard and axe coverage (2026-12-12).** The classic script shares one 2,735-byte
gzipped keyboard download for statistical, grid, polar, hierarchy and funnel-area stops.
Histogram and treemap stops passed in Chromium, Firefox and WebKit. The offline Python widget
and inline browser export include the companion. The main classic script measured 712,380 bytes
gzipped against the existing 712,500-byte limit. All 52 size checks passed. The Chromium bundle
suite passed 82 tests with one skipped. All 12 packed-package tests passed, and all 19 packed
packages passed lint. Python passed 54 tests with two skipped. The 680-case Chromium interaction
run for this increment reported 670 passes, two skips and eight initial failures. All eight
passed when rerun in isolation.

The Chromium axe suite passed 43 checks. The local tile-map fixture passed a separate audit.
The new checks cover candlesticks, images, icicles, parallel categories, scatterplot matrices,
geographic points and regions, and tile-map attribution. The audits cover chart DOM and
controls. VoiceOver and NVDA sessions still need users and the named platforms.

**Tile-map navigation (2026-12-13).** The chart cursor visits scatter points, region centers,
and contributing density samples in the map viewport. Announcements reuse hover labels and
honor templates. Enter emits clicks with the original sample or location indices. Chromium
verified current and legacy trace names, skipped density samples, and updated stops after a pan.
The keyboard code and density renderer are loaded on demand. The initial map entry measures
141.23 kB gzipped against its 142 kB budget. All size gates, 41 Chromium map tests, and ten
headless Chromium tests passed, including navigation in the classic tile-map companion.
Firefox and WebKit each passed both keyboard cases and both density rendering paths.
Scoped verification passed 72 unit tests. The full Chromium interaction run passed 703 tests
and skipped two. One graph-worker case timed out during browser context setup and passed on its
own in 9.3 seconds.

**Image pixel navigation (2026-12-12).** The grid cursor follows the visible pixels in screen
order and uses their existing hover labels for coordinates and color. The ESM regression covers a
cropped image with negative horizontal spacing and the default reversed vertical axis. The
script-tag regression verifies that images share the keyboard download already used by other traces.
Both passed in Chromium and WebKit. The image visual suite passed all five examples. All size
gates passed, with the updated classic script at 712,381 bytes gzipped and its keyboard companion
at 2,908 bytes. The range selector's forward and reverse Tab order also passed in WebKit.

**Indicator navigation (2026-12-12).** Each indicator exposes one stop with its value, delta and
gauge details, using the same text as its accessible description. Page Up and Page Down move
between indicators. The classic script shares the existing keyboard companion, with measured
sizes of 712,415 bytes and 3,014 bytes gzipped respectively.

**3D bar navigation (2026-12-12).** The cursor visits drawable bars in data order and places the
label at the same projected end as pointer hover. Keyboard tests cover categorical positions,
stacked bases, and custom hover templates. The script-tag 3D add-on supplies these stops, with
a measured 120,334 bytes gzipped under its 121,000-byte cap.

**Cone navigation (2026-12-12).** Keyboard stops announce each cone's position and norm, with
vector components and custom hover text when configured. Missing and zero vectors are skipped.
The shared scene cursor preserves the bar and scatter keyboard behavior. The classic 3D add-on
measured 120,227 bytes gzipped under the existing 121,000-byte cap.

**Surface navigation (2026-12-12).** The cursor visits finite grid points in row order and uses
the existing hover label, including per-point `surfacecolor` in templates. The regression covers
missing grid values and verifies camera keys on a scene without point stops. The combined ESM
trace accessibility chunk measured 4,587 bytes gzipped against its existing 4,600-byte cap
after removing redundant scene data from the keyboard builders. The classic 3D add-on measured
120,343 bytes against its 121,000-byte cap.

**Mesh navigation (2026-12-12).** The cursor follows vertices or triangle centers according to
the trace's color granularity. It shares pointer hover labels and ignores vertices outside
usable triangles. The 30-case keyboard and hover regression passed in Chromium, and the classic
3D keyboard fixture passed in Chromium and WebKit. The combined ESM trace accessibility chunk
measured 4,587 bytes gzipped and the classic 3D add-on measured 120,602 bytes.

**Streamtube navigation (2026-12-12).** Each drawn tube exposes a stop at its first sample.
The live region reads the existing vector-field hover label, including `norm`, `divergence` and
custom templates when configured. The combined ESM trace accessibility chunk measured 4,587
bytes gzipped and the classic 3D add-on measured 120,672 bytes.

**Isosurface and volume navigation (2026-12-12).** Each depth plane with a drawn mesh sample
or a contributing ray-marched voxel exposes one stop. The stops reuse the existing hover label,
including the field value and its formatting. Keyboard and hover tests cover isosurfaces,
ray-marched volumes and stacked volumes. The classic 3D add-on measured 120,973 bytes gzipped
against its existing 121,000-byte cap.

**Scatter plot matrix navigation (2026-12-12).** The cursor visits visible samples in data order
using the first populated cell. The live region uses that cell's dimension names and values
from the existing hover label. The classic regression also covers a matrix with its diagonal
hidden.

**Table keyboard navigation (2026-12-12).** Arrow keys move between cells in display order.
The live region announces the column header and formatted cell value. The table scrolls to
the cursor's row and still lays out only the visible window and its measurement margin. The
interaction regression reaches row 200 and verifies that keyboard navigation follows a column
reorder. The classic table renderer and its accessibility features load together on first use.
The scatter plot matrix and table passed the classic keyboard checks in Chromium and WebKit,
all nine focused Chromium interaction cases, 11 visual examples, and the two axe checks.
The installed script-tag test also replaces a focused histogram with a table. The inline export
announces the last cell without fetching a table script. All 53 size checks passed. The main
classic script measured 706,093 bytes gzipped and the table companion measured 8,108 bytes.

**Remaining.** The VoiceOver and NVDA pass still needs macOS, Windows and screen-reader users.
Track the wider platform audit and conformance report in [V3-Y1](backlogv3.md#v3-y1--audited-with-a-published-conformance-report--p0--m).

Acceptance: every registered trace type has a keyboard spec, and the stated WCAG 2.1 AA claim
names what was tested.

### V2-F6 — Theme tokens and automatic colour scheme · P1 · M · ✅ Verified locally (2026-12-13)

ADR-021 keeps dark as the default.

- [x] Templates that read CSS custom properties from the host element and update on change.
- [x] `template: 'auto'` following `prefers-color-scheme`, with a light and dark pair (BW-31).
- [x] `defineTheme` for user themes, with the contrast tests available as a helper.
- [x] Remove the deprecated `holochart-dark` alias (ADR-021).

Acceptance: toggling the page's colour scheme restyles a chart without a `relayout` call.

**Implementation (2026-12-13).** Inline and registered templates can use standalone CSS
`var(--name)` references in layout and trace defaults. A chart reads computed values from
its host, including inherited properties, and redraws when those values change. Image export
captures the resolved colours. Animation targets use the same defaults, and the untrusted
figure guard screens resource URLs after CSS substitution. The authored template is preserved
in the figure. The guide shows `defineTheme(name, template)` and `themeContrast()` with host
tokens. [Themes and templates](../../apps/docs/customization/themes-templates.md)

**Verification.** `pnpm verify` passed with 5,794 unit tests. Chromium passed 123 bundle tests,
with one native clipboard skip. Firefox and WebKit each passed the ESM and classic host-theme
tests. The visual suite finished with 972 passes and 105 skips after replaying 51 first-pass
failures against a fresh sandbox server.
The existing `'auto'` interaction test and 57 focused unit tests passed. All 130 size gates
and 37 API checks passed. Gzip sizes were 163,744 bytes for core plus scatter (163,750-byte
limit), 256,944 bytes for Basic (257,000-byte limit), 1,617 bytes for the optional browser
theme chunk and 711,952 bytes for the main classic bundle (712,500-byte limit).

### V2-F7 — Right-to-left layouts and reviewed translations · P1 · L

Evidence: bidi works inside labels only; nothing mirrors, page `dir` is ignored, and Arabic and
Hebrew have no UI strings (`apps/docs/fundamentals/locales.md:236-262`). Ten locales carry
machine-translated a11y strings with no review (`packages/locales/src/index.ts:5-8`). The
locale test asserts only "at least 20" of 76.

- [ ] `dir`-aware layout: y-axis side, legend, colorbar, modebar, hover label alignment.
- [ ] Arabic and Hebrew UI strings; native review of all translated strings.
- [ ] Visual baselines with real RTL glyphs.
- [ ] Decide whether number and date formatting moves to `Intl` (cuts bundle size; see V2-C9).

Acceptance: a chart inside `dir="rtl"` mirrors, with baselines to prove it.

---

## Track G: frameworks and embedding

| ID    | Item                                          | Pri | Size | Prior ID      |
| ----- | --------------------------------------------- | --- | ---- | ------------- |
| V2-G1 | `<holo-chart>` web component                  | P0  | M    | S3.3          |
| V2-G2 | React, Vue, Svelte and Angular wrappers       | P0  | L    | S3.3, E18.5   |
| V2-G3 | Bundler fixtures and SSR recipes run for real | P0  | M    | S2.9 residue  |
| V2-G4 | Script-tag reach: geo, graph and CDN variants | P1  | M    | B:861, B:1142 |
| V2-G5 | Plotly compatibility facade                   | P2  | M    | PC05, P:2542  |
| V2-G6 | Arrow adapters in core                        | P2  | M    | E1.10         |

### V2-G1 — `<holo-chart>` web component · P0 · M · ✅ Done locally (2026-12-13)

`@mk7s/holochart/element` exports `defineHoloChart()`. Plain HTML can load the optional
`holochart-element.iife.min.js` after the main classic script. The integration guide covers both.

- [x] A custom element with `figure`, `config` and `template` properties, events re-dispatched
      as DOM events, resize handling, and cleanup on disconnect.
- [x] Works in the shared-renderer mode and under the documented same-origin script CSP.

Chromium, Firefox and WebKit verified assignments made before registration, an update on the same
chart, responsive resize, disconnect and reconnect, and clearing the figure. The classic test used
the shared renderer and a same-origin policy with the chart's inline styles allowed. The module
test verified canceling a legend toggle and recovering from a rejected strict update. The installed
tarball exposed both entry points, and importing and calling `defineHoloChart()` worked in Node.
The classic add-on is 901 bytes gzipped and the module entry is 1.28 kB. The main classic script's
SHA-256 matches the build before the add-on. The Chromium bundle suite passed 96 cases and
skipped one native clipboard case. The packed suite passed 14 cases on its first run. The installed
ESM check passed after adding both entries to the published manifest. The webpack and Next.js
fixtures passed against the final tarball with a longer build deadline. All 67 size gates passed.

Acceptance: the element works in plain HTML and is the base of each wrapper in V2-G2.

### V2-G2 — React, Vue, Svelte and Angular wrappers · P0 · L

Evidence: the React, Svelte and Angular recipes in `apps/docs/guides/frameworks.md` "were never
run in their frameworks" (line 25). `react()` diffing already exists in runtime.

- [ ] One package per framework: typed props from the generated figure types, event props, a
      ref to the `Chart`, StrictMode and HMR safe, server-render safe (renders a sized
      placeholder).
- [ ] A fixture app per framework in `tests/package`, run in CI.
- [ ] Wrappers join the Changesets fixed group or version on their own; decide which.

Acceptance: each wrapper's fixture mounts, updates, resizes and unmounts with no leak.

**Queue status (2026-12-13).** The custom-element prerequisite is complete locally.
The wrapper packages still wait for the V2-B8 plugin API freeze and its V2-B2 prerequisite,
as listed in the critical path below.

### V2-G3 — Bundler fixtures and SSR recipes run for real · P0 · M · ✅ Done (local, 2026-12-12)

- [x] Packed fixtures for Next.js App Router with webpack and Turbopack, standalone webpack 5,
      Rollup, esbuild, Parcel 2, and Vitest Browser Mode.
- [x] Exercise module workers and lazy drawing and export in each browser fixture. The shared
      probe requires real worker results and compares output and retained input buffers.
- [x] Verify the ESM and CommonJS import paths in Node and the Next.js static render and hydration.

**Packed verification (2026-12-12).** The Rollup, esbuild, Parcel, and Vitest fixtures passed
against the local tarballs. Parcel 2 uses package exports from the workspace root. Rollup and
esbuild explicitly emit the workers as chunks. The test workspace uses the repository's
lifecycle-script decisions to install esbuild and the Parcel toolchain.

Acceptance: every bundler named in the installation guide has a passing fixture.

### V2-G4 — Script-tag reach: geo, graph and CDN variants · P1 · M

Evidence: geo and graph are not in either IIFE build; prebuilt variant bundles were deferred
(`docs/release/bundle-size.md:1125-1127`).

- [ ] Add-on IIFE files for geo, graph and map, on the 3D add-on's pattern. Geo done
      (2026-12-08): `holochart-geo.iife.min.js` (`src/iife-geo.ts`, `iifeGeoAddonPlugin` in
      `scripts/build/iife-split.ts`), 136.1 kB min + gzip against a new 140 kB row, with the
      1:110m basemap inlined and the 1:50m data as `holochart-geo-{base,extras}-50m.json` next to
      it (`traces-geo/src/basemap/chunks.script.ts`). The headless exporter loads it;
      `tests/bundle/iife-geo.spec.ts`. Graph and map are not built.
- [ ] Named variants (basic, cartesian, finance, full) with budgets.

Acceptance: a single HTML file draws a choropleth from a CDN.

---

## Track H: Python

| ID    | Item                                          | Pri | Size | Prior ID        |
| ----- | --------------------------------------------- | --- | ---- | --------------- |
| V2-H1 | Publish `holochart-py` to PyPI                | P0  | M    | roadmap M8      |
| V2-H2 | Two-way sync and binary transport             | P0  | L    | W:217, 528, 817 |
| V2-H3 | Full catalogue and static output from Python  | P1  | L    | W:817           |
| V2-H4 | More notebook hosts                           | P1  | M    | SITE-26         |
| V2-H5 | Streamlit and Dash components (done by V3-P2) | P2  | M    | —               |
| V2-H6 | Python package hygiene                        | P1  | S    | —               |

### V2-H1 — Publish `holochart-py` to PyPI · P0 · M

Evidence: `packages/holochart-py/pyproject.toml:7` has `version = "0.0.0"`; no workflow
publishes it; `python.yml` tests Python 3.10/3.12/3.14 × Plotly 5/6/7 × anywidget 0.9/0.10/0.11.

- [x] Confirm the PyPI name; version the wheel from the npm release it embeds. `holochart-py`
      (and `holochart`) were unclaimed on 2026-12-06. A hatch metadata hook takes the version from
      the staged npm release: `0.1.0-alpha.N` → `0.1.0aN` (`build_assets.pep440_version`, which
      refuses other prerelease tags); `holochart.npm_version` reports the npm one.
- [x] A release job with trusted publishing, sdist and wheel checks, and an install test from
      the built wheel. `release.yml` `pypi-build` (after npm `publish`): `release_build.py` stages
      the published tarball, builds the sdist and a wheel from the sdist, checks version, files,
      licenses and that `widget.js` came from that tarball; `twine check --strict`; install in a
      fresh venv; `smoke_installed.py`. `pypi-publish` uploads from the `pypi` environment with
      `pypa/gh-action-pypi-publish`. Both skip unless `PYPI_PUBLISHING` is `true`; maintainer setup
      (pending trusted publisher) is in `docs/release/releasing.md`. `python.yml` runs the same
      build from a fresh `pnpm pack` on every push. Run locally on 2026-12-07: 0.1.0a0 built,
      twine passed, fresh-venv smoke passed.
- [x] Dependabot for the pip ecosystem; `python.yml` now on `checkout@v7`, `setup-python@v6`,
      `upload-artifact@v7`.

Not done: the first upload itself, which needs the maintainer's PyPI trusted-publisher setup.

Acceptance: `pip install holochart-py` followed by `fig.show(renderer="holochart")` draws a chart
in a fresh environment.

### V2-H2 — Two-way sync and binary transport · P0 · L · ✅ Done (2026-12-07)

Evidence: the widget syncs four traits (`src/holochart/widget.py:31-61`) and nothing flows back
(`README.md:61-62`). The figure is JSON in a `traitlets.Any`, replaced whole on each update, with
no binary buffers (`widget.py:28, 40`).

- [x] Click, hover, selection and relayout events to Python callbacks; `selected_points` and
      current axis ranges as readable traits. `click_data`, `hover_data` (opt-in, rAF-throttled),
      `selected_data`, `selected_points` (int32 indices per trace, sent as buffers),
      `relayout_data`, `axis_ranges`, `render_info`; `on_click`/`on_hover`/`on_selection`/
      `on_relayout`. A new figure clears the selection.
- [x] Incremental updates (`restyle`, `relayout`, `extend_traces`) instead of full replacement.
      Also `prepend_traces`; sent as custom messages with buffers, applied to every open view, and
      a view opened later starts from the live chart.
- [x] NumPy and Arrow columns sent as binary buffers, using the engine's typed-array path. NumPy,
      pandas (nullable dtypes as float64 with NaN), Polars, pyarrow and narwhals columns; i8/u8
      narrowed to i4/u4 (f8 when they do not fit); plotly.py's base64 arrays decoded back to bytes.

Verified: 38 pytest functions; `tests/bundle/notebook-events.spec.ts` (3 tests: events and
binary, in-place updates and later views, report); a 10M-point Polars/Arrow scatter drawn in a
real JupyterLab (`examples/notebooks/benchmarks/`).

Acceptance: a selection in the browser is readable in the next cell, and a 5M-point NumPy array
reaches the chart without JSON encoding.

### V2-H3 — Full catalogue and static output from Python · P1 · L

Original evidence: geo and graph were absent from the wheel, and notebook output was widget-only.
The wheel inlines about 3.2 MB.

- [ ] Geo, graph and map as lazily loaded assets, not inlined.
- [ ] `to_html` (standalone and CDN modes).
- [x] `to_image` and `write_image` through V2-D3.
- [x] Opt-in static PNG MIME output alongside the widget, verified in a saved notebook and
      nbconvert. See `examples/notebooks/host-check/static-preview.ipynb`.

Acceptance: a saved notebook shows its charts as images where widgets cannot run.

### V2-H4 — More notebook hosts · P1 · M

Original evidence: only JupyterLab 4.6 and Notebook 7.6 had verified live checks. SITE-26's
launcher buttons wait on reproducible hosted checks. See `apps/docs/python/environments.md`.

- [x] Verify the VS Code desktop and JupyterLite widget smoke tests; document GPU and
      widget-manager caveats. Dated results are in `examples/notebooks/host-check/README.md`.
- [ ] Finish the hosted Colab and Binder checks. The signed-out Colab check stopped at sign-in.
      The marimo app path is covered separately by V3-P2.
- [x] Run live JupyterLab and Notebook smoke checks on 3.12 as well as the full 3.14 leg.

Acceptance: the environments page lists each host as verified, with a dated run.

### V2-H6 — Python package hygiene · P1 · S

Evidence: imports the private `plotly.io._base_renderers` (`src/holochart/renderer.py:4`); no
`py.typed`, ruff or mypy; 10 pytest functions.

- [x] Public Plotly API only, type hints with `py.typed`, and Ruff and strict mypy in CI
      (BW-42, 2026-12-08). The wheel exposes the public types to a separate consumer.

Acceptance: mypy strict passes and no private Plotly import remains.

---

## Track I: documentation and developer experience

| ID    | Item                                              | Pri | Size | Prior ID      |
| ----- | ------------------------------------------------- | --- | ---- | ------------- |
| V2-I1 | Playground with shareable links                   | P0  | L    | S3.9, E19.6   |
| V2-I2 | Versioned docs and migration tooling              | P0  | M    | S3.10, E19.12 |
| V2-I3 | Finish the stub and draft pages                   | P0  | M    | B:395-399     |
| V2-I4 | Example attribute coverage from 34% to 70%        | P1  | M    | S3.12         |
| V2-I5 | Docs pipeline: previews, `llms.txt`, site residue | P1  | S    | SITE-22–28    |

### V2-I1 — Playground with shareable links · P0 · L · 🟡 Partly done (2026-12-12)

The [docs playground](../../apps/docs/playground/index.md) uses V4-L2's private-link codec. It edits
figure JSON, previews the chart in the isolated viewer and restores a shared figure from the URL.

- [x] Figure JSON editor and URL state for the preview.
- [x] JavaScript mode that computes and previews a shareable figure.
- [x] Typed completion from the generated types.
- [x] "Open in playground" for examples that expose a live figure.
- [x] StackBlitz handoff for gallery examples whose dependencies are published.
- [ ] Enable the remaining StackBlitz handoffs after the decision-tree and distribution entry points are published.
- [x] Bundled sample datasets in the JSON editor.
- [x] Plotly JSON mode with a V2-E2 import report and a link carrying the converted figure.

Acceptance: a bug report can link to a playground URL that reproduces it.

**Local check (2026-12-11).** Pinned Chromium verified normal JSON editing and a Plotly import
in both the dev server and the staged production preview. The import test checks the
`scattergl` rename, legacy title rewrite and dropped `layout.mapbox` setting in the report,
preview and decoded share link. Scoped `pnpm verify` and docs page lint passed.

**Plotly comparison (2026-12-12).** Plotly imports now open the original and converted charts
side by side and show diagnostics from before conversion. The original runs in a sandboxed
iframe with the pinned Plotly.js 4.1.1 strict bundle served by the docs site. Plots that depend
on remote resources can have missing layers. Staged Chromium verified the original
`scattergl` canvas and modebar, Holochart description, validation diagnostics and decoded
converted share link. Firefox and WebKit also rendered the original SVG scatter fixture.

**Bundled samples (2026-12-12).** Load synthetic flower measurements, closing prices, or
distributions directly into the JSON editor. Each sample renders in the preview and keeps its
data in the share link. Chromium verified the title, trace type, and number of rows after decoding
each link on both the dev server and the staged production build.

**Example handoff (2026-12-12).** The visible playground button copies the current figure into
the JSON editor using a private link or the existing local handoff for large figures. The
StackBlitz button sends the selected standalone JavaScript, its dependencies, and a Vite starter
when clicked. The gallery generated standalone source for 891 browser examples. Chromium verified
the figure handoff and intercepted a StackBlitz project submission to check its source and manifest
in dev and in the full production docs preview.
That scatter starter built and rendered locally with the packages installed from npm. For examples
with several live charts, the playground opens the first figure in the preview.
An import audit against the published alpha found 20 examples using the unpublished decision-tree
or distribution entries. Their JavaScript downloads remain available and the source panel explains
when the StackBlitz action will appear.

**JavaScript mode (2026-12-12).** An explicit run evaluates a module in a disposable worker in
an opaque sandbox. The script exports a figure, which the preview and share codec handle through
the same path as JSON. The resulting link opens as figure JSON. Chromium, Firefox and WebKit worker
checks confirmed typed arrays round-trip and network requests are blocked. Chromium passed the
playground tests in dev and in the production sharing stage, including errors, timeout, and recovery.

**Typed completion (2026-12-12).** JavaScript mode loads Monaco and the workspace's built package
declarations on demand. `defineFigure` gives the editor the full figure type for suggestions and
diagnostics. Chromium accepted a generated `bar3d` suggestion in dev and in the production sharing
stage and confirmed that JSON mode leaves the TypeScript worker unloaded. The editor uses DOMPurify
3.5.1 through a scoped patch that replaces Monaco's vendored sanitizer import.
[DOMPurify advisory](https://github.com/advisories/GHSA-hrxw-jjj6-2g2j).

### V2-I2 — Versioned docs and migration tooling · P0 · M · 🟡 Partly done (2026-12-12)

- [ ] Versioned paths with a switcher; the alpha docs stay reachable.
- [x] A changelog-driven migration page per minor and a saved-figure template codemod.

**Migration tooling (2026-12-12).** The docs generator creates `/migrations/v0-1/` from the
released changelogs and links it from the migration index. A fixture confirms that the
0.1 alpha instructions remain at that URL after a newer minor appears. The repository codemod
updates the old template names in saved figures and frame layouts while preserving the rest
of the JSON file. The release guide also points to the CLI's safe schema repairs.
Chromium followed the migration links under the default and versioned docs bases.

The immutable site archive and public version switcher still need a hosting arrangement.
The rolling deployment script enforces the Pages Free limit of 20,000 files.
[Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/#files).

Acceptance: a link to a versioned page keeps working after the next release.

### V2-I3 — Finish the stub and draft pages · P0 · M · 🟡 Partly done (2026-12-13)

Evidence (`status: stub` or `draft` in front matter): `migration.md`,
`getting-started/from-d3.md`, `from-chartjs.md`, `extending/custom-trace.md`,
`extending/component-plugin.md`, `extending/trace-module-contract.md`,
`customization/three-objects.md`, `customization/extrusion-2-5d.md`, `customization/index.md`,
`guides/frameworks.md`, `guides/ssr.md`, `guides/dashboards.md`.

- [x] d3 and Chart.js migration, customization overview, three.js objects, custom traces and the
      trace-module contract pages.
- [x] Migration index and extrusion and 2.5D guide.
- [ ] Component plugin guide after V2-B8.
- [x] SSR after V2-D3.
- [ ] Frameworks after V2-G2.
- [x] Dashboards after V2-F2. The guide shows linked charts and live crossfiltering.
- [x] A docs gate that fails the build on a stub linked from navigation (BW-37).

**Guide review (2026-12-12).** The migration index links released guides and identifies the
source-checkout changes below them. The 2.5D guide describes the Cartesian view and shows how
to register face-on bar extrusion in a partial bundle. Chromium rendered both pages, opened
the 0.1 migration guide, and ran the partial example with only the bar trace registered. The
migration and changelog tests passed. Sharing guide verification stays in [V4-L5](backlogv4.md).

**SSR guide (2026-12-13).** Node 26 imported the packed ESM, built an Express figure, and
confirmed that drawing requires the browser. Production fixtures used the guide's Next.js
Client Component and dynamic import, and Nuxt's mounted Vue component, `<ClientOnly>` and
`.client.vue` wrapper. Chromium checked that their server HTML reserved 400 px and that the
charts hydrated, applied a new figure, resized with `config.responsive`, and remounted without
errors. In Nuxt, the wrapper mounts the chart as a child so its element is ready for the mount
hook. Docs lint passed. The component plugin, framework wrappers and dashboard guides still
depend on their respective stories.

**Dashboard guide (2026-12-13).** V2-F2 added the linked-chart recipe and the 100,000-order
crossfilter example. The dashboard guide is complete.

Acceptance: no stub or draft page is reachable from the sidebar.

### V2-I5 — Docs pipeline: previews, `llms.txt`, site residue · P1 · S

- [ ] PR preview deployments; `docs.yml` fails loudly when deploy secrets are missing.
- [ ] `llms.txt` and a machine-readable attribute index (E19).
- [ ] SITE-22, 23, 25, 27 and 28 stay in `backlog-site.md`; this item tracks them as a gate.

The missing-credential guard and staging checks pass locally. The rebuilt PR preview passed
browser checks in local Cloudflare Pages. The hosted checkbox stays open until a PR deploys
and returns a preview link from the repository's `docs-preview` environment.

Acceptance: every docs PR has a preview link.

---

## Track J: quality, release and governance

| ID    | Item                                                  | Pri | Size | Prior ID    |
| ----- | ----------------------------------------------------- | --- | ---- | ----------- |
| V2-J1 | Real browsers, devices and a second baseline platform | P0  | L    | S2.5, E20.5 |
| V2-J2 | Supply-chain and security scanning                    | P0  | S    | —           |
| V2-J3 | Coverage and CI hygiene                               | P1  | S    | —           |
| V2-J4 | Governance, support and privacy                       | P1  | S    | —           |

### V2-J1 — Real browsers, devices and a second baseline platform · P0 · L · 🟡 Partly done (2026-12-12)

The [browser support matrix](../release/browser-support.md) records the desktop browser runs
and tracks the manual tests from B:278 and B:290. The visual baselines use Chromium with SwiftShader.

- [x] Keep tested browser versions in the support matrix and link to it from the versioning guide.
- [ ] Run the manual checklist and establish minimum versions from the results.
- [ ] A hardware-GPU smoke suite on real Safari, iOS Safari and Android Chrome.
- [x] Run the classic 3D and context-restore cases on Linux Firefox and record touch tap coverage
      in Firefox and WebKit.
- [x] Re-enable the 3D screenshot tests in the pinned Linux WebKit suite.
- [ ] Clear the macOS Firefox `fixme`s and verify multi-step touch on devices.
- [x] Default-branch browser and property nightly failures each report to one tracking issue.
      Duplicate reporting for the same run is suppressed. The first hosted failure will verify
      issue creation with the repository token.

**Linux browser replay (2026-12-12).** All nine Firefox classic 3D tests passed. The restored-frame
case passed after recognizing the specific Firefox shadow-map warning and checking all four frames.
Firefox and WebKit each passed four touch cases. Seven multi-step gesture cases still use
Chromium's DevTools Protocol. Chromium passed all nine classic 3D tests and all six context-loss
cases, including an isolated pass after the first restored-frame attempt hit a sandbox import
timeout. The hardware and native-device passes remain open.

**Linux WebKit GPU picking (2026-12-12).** All 17 scene clipping screenshot cases passed in the
pinned image. Surface highlight lines and graph neighborhood dimming each passed twice. The WebKit
skips for those scenarios are removed. See [W2](../release/browser-support.md#known-issues).

**Classic-script text recovery (2026-12-13).** Chromium, Firefox and WebKit each passed the
blocked-worker and blocked-font tests in the pinned Linux image. Each chart mounted, applied an
update and logged one text warning. Native browser and GPU checks remain open.

Acceptance: the browser support page lists tested versions with dated runs.

### V2-J2 — Supply-chain and security scanning · P0 · S

Evidence: no CodeQL, OSV, audit or SBOM step exists under `.github/`; actions are pinned by tag.

- [x] CodeQL, dependency review on PRs, an SBOM attached to each GitHub release (BW-17, local).
- [x] Actions pinned by commit SHA and least-privilege `permissions` on every workflow.

Acceptance: the OpenSSF Scorecard run has no high-severity finding. Not verified on GitHub yet.
Hash-locked Python CI and release installs cleared the five local pinning findings. The local
workflow checks scored 10/10 on Dangerous-Workflow, Pinned-Dependencies and Token-Permissions.

### V2-J3 — Coverage and CI hygiene · P1 · S · ✅ Coverage floors verified locally (2026-12-13)

Evidence: thresholds cover core, runtime, render and trace `calc*.ts` only
(`vitest.config.ts:54-67`); components, express, themes and locales have none. The comment at
`.github/workflows/ci.yml:170` gives a stale spec count. 3D hover specs flake under CPU load.

- [x] Thresholds for components and express; a published coverage summary (BW-18).
- [x] Isolate the 3D hover specs in their own shard (BW-18).

Acceptance: every package under `packages/` has a coverage threshold.

**Status (2026-12-13):** Vitest enforces whole-package floors for all 19 TypeScript packages
and requires a floor for each new source package. The existing per-module and trace-calc gates
remain. The Python matrix checks branch and statement coverage of the installed wheel at 60%
and writes the report to the job summary. Python 3.10, 3.12 and 3.14 each passed 53 tests (five
opt-in skips per lane), with coverage of 61.52%, 63.07% and 63.04%, respectively.
`pnpm verify` and actionlint passed. The enforcing runs met all coverage floors on Node 22 and 26.
Node 22 passed 9,880 tests. Node 26 passed 9,879 and hit a 60-second timeout in the existing
Core JSON Patch property. Both Node 26 timeout seeds passed when that property ran by itself.

### V2-J4 — Governance, support and privacy · P1 · S · ✅ Verified locally (2026-12-13)

Evidence: single-owner `CODEOWNERS`; no GOVERNANCE, SUPPORT or FUNDING file; no stated telemetry
stance. Fallback fonts are fetched from a CDN for missing glyphs (`README.md:163`), and tile maps
(V2-E3) will add third-party requests.

- [x] GOVERNANCE and SUPPORT pages; a release cadence; the 6-month previous-major window from
      `versioning.md:111-114` restated where users look.
- [x] A privacy page: no telemetry, every network request the library can make, and how to turn
      each one off.

Acceptance: the privacy page is linked from the README and is true under a network-blocked test.

**Status (2026-12-13):** The README links to the governance, support and privacy pages. The
privacy inventory now covers optional tile providers and their assets, 3D textures,
`<holo-chart src>`, and fonts in live MCP charts. The tile-map tests block tile and third-party
requests while drawing and exporting the default basemap and an untrusted style. Both cases
passed in Chromium, Firefox and WebKit. All 46 Chromium tile-map tests passed, along with the
packaged Chromium smoke for bundled geographic maps and untrusted 3D materials.

---

## Track K: exploratory, not scheduled

Recorded so they are neither lost nor started early. All are P2.

| ID    | Idea                                                     | Source              | Start when                                       |
| ----- | -------------------------------------------------------- | ------------------- | ------------------------------------------------ |
| V2-K1 | HDR and wide-gamut output                                | `research.md`       | V2-C10 decided; both "argue for WebGPU" (R:229)  |
| V2-K2 | `@mk7s/holochart-video` and `apps/studio`                | `research.md`       | V2-D3 gives deterministic headless frames        |
| V2-K3 | Shader hooks, post-processing, SSAO, bloom               | E8.8, E8.12         | V2-B8 frozen, so hooks have a stable contract    |
| V2-K4 | GPU graph simulation; `graph3d` LOD and edge bundling    | B:1101, ADR-029:126 | V2-E17 done and a user has a graph that needs it |
| V2-K5 | Flat-to-globe transition; globe perspective and lighting | B:848, ADR-028      | V2-E15 globe depth test done                     |
| V2-K6 | GraphML import                                           | B:1133              | Someone asks                                     |
| V2-K7 | 10m basemap as a separately hosted asset                 | ADR-024:129         | V2-G4 has an asset-loading story                 |

---

## Reviewed carryover from the older plans

These are scoped follow-ups from the [carried-over ledger](carried-over.md). The
source IDs identify the historical rows. Where an existing story already owns the work, use this
checklist as its acceptance detail, not as a second feature commitment.

### Carryover for schema and interactions

V2-B8, V2-E4, V2-E11–E13 and V2-F1–F5 own the related work.

- [ ] `plan.md:575` — Finish gradient and pattern support for shape fills, not just solid shapes or trace fill gradients.
- [ ] `plan.md:592` — Finish or explicitly reject the remaining text-font variants and line positioning across renderers.
- [ ] `plan.md:601` — Settle the optional LaTeX text path, including renderer and export behavior.
- [ ] `plan.md:670` — Complete axis tick synchronization on overlaid axes. Other tick modes are not reopened.
- [ ] `plan.md:674` — Audit and close the uncovered axis tick-label mode, position, overflow, step and shift cases.
- [ ] `plan.md:683` — Verify tick label draw order for axes below traces and fix it if still layered above them.
- [ ] `plan.md:688` — Keep configurable display time zones in V2-E12. Verify output around DST while retaining UTC internally.
- [ ] `plan.md:716` — Add or explicitly defer spike labels on the axis.
- [ ] `plan.md:744` — Finish mixed subplot specs with ternary after V2-E4. Verify scene, polar and domain combinations.
- [ ] `plan.md:753` — Extend uniform text sizing to remaining funnel and hierarchy traces, with a shared cross-trace test.
- [ ] `plan.md:785` — Resolve axis-referenced annotation tail dragging and click-to-show subplot matching.
- [x] `plan.md:863` — Verify SPLOM linked brushing under V2-F2. Box and lasso selections in one cell highlight the same samples across the matrix, and clearing restores all cells.
- [x] `plan.md:868` — Verify annotation and shape click event payloads while adding the missing modebar/event aliases in V2-F3.
- [ ] `plan.md:1046` — Decide a trace label overlap/culling option rather than reopening axis overlap handling.
- [ ] `plan.md:1875` — Define which lifecycle hooks are stable under V2-B8, including mutation permissions and error handling.
- [x] `backlog.md:314` — Verified forward and reverse Tab stops in the keyboard controls spec on Playwright 1.65.1’s WebKit project.
- [x] `backlog.md:501` — Restored the existing trace keyboard stops through an on-demand IIFE with the existing size gates.
- [ ] `backlog.md:505` — Close the remaining point and region keyboard gaps under V2-F5. Refresh the trace inventory first because the original list predates recent work.

### Carryover for geo and tile maps

Treat the existing geo subplot and the proposed tile-map package separately. See V2-E3, V2-E17 and ADR-024–028.

- [ ] `plan.md:1481` — Own MapLibre integration and context choice in V2-E3 / ADR-027.
- [x] `plan.md:1482` — Implement densitymap with radius and fallback under V2-E3.
- [ ] `backlog.md:704` — Check outstanding geo/tile ADR decisions, especially ADR-027. Preserve accepted projection and basemap decisions.
- [ ] `backlog.md:710` — Confirm reuse terms before substituting current Plotly topojson. Retain Natural Earth in the meantime.
- [ ] `backlog.md:740` — Verify staged 50m first draw vs. the already shipped interaction swap; preserve visual parity under ADR-025.
- [ ] `backlog.md:742` — Re-measure 50m payload size and simplification error, and decide whether the old 235 kB target still applies.
- [ ] `backlog.md:761` — Keep the unimplemented scattergeo marker and hover-template attributes in the parity tail.
- [ ] `backlog.md:763` — Measure long geo line rotation and evaluate simplification without losing visible topology.
- [ ] `backlog.md:780` — Evaluate coarse copies or worker projection for large user GeoJSON rather than assuming Natural Earth timings apply.
- [ ] `backlog.md:807` — Audit default fit for the named cropped projections against the supported projection examples.
- [ ] `backlog.md:811` — Verify translucent fills at the Craig/Wiechel rim before changing their tessellation.
- [ ] `backlog.md:827` — Add a noncolor choropleth encoding example or make the supported label alternative explicit in the conformance evidence.
- [ ] `backlog.md:834` — Measure the heavy 50m globe leak case before adjusting its fixtures or hosted suite timeout.
- [ ] `backlog.md:868` — Evaluate flat-to-globe transitions with predictable picking and context usage under the existing 3D transition design.
- [ ] `backlog.md:875` — Check globe-frame clipping for tall arcs and prisms at scale 1, including combined extents.
- [ ] `backlog.md:877` — Decide supported globe tilt, perspective and lighting options without conflating orthographic and satellite projections.
- [ ] `backlog.md:878` — Fix dashed graticule phase during globe rotation or record the accepted raster limitation.
- [ ] `backlog.md:879` — Verify user-facing globe hover labeling for prism elevation, not just the elevation event payload.
- [ ] `backlog.md:880` — Add context-loss coverage with choropleth prisms and raised regions present.
- [ ] `backlog.md:885` — Implement and verify the layout.map style and three map traces under V2-E3.
- [ ] `backlog.md:890` — Validate the density float render target and SwiftShader fallback in tile-map CI.
- [x] `backlog.md:893` — Keep tile attribution visible and do not add a default key-requiring provider.
- [ ] `backlog.md:895` — Measure multi-map context usage and document composition limits before publishing tile maps.
- [ ] `backlog.md:897` — Cover failed and slow tile readiness/export with bounded waits in the map package.

### Carryover for graph layout and interaction

V2-E17 owns stabilization. Keep performance evidence specific to the layout and host.

- [ ] `backlog.md:1011` — Decide per-link dash and arrowhead variation with performance expectations.
- [ ] `backlog.md:1012` — Correct or document node-boundary clipping for noncircular symbols and arrowheads.
- [ ] `backlog.md:1014` — Decide whether hidden groups influence graph layout and autorange. Lock the resulting behavior with a test.
- [ ] `backlog.md:1015` — Confirm ADR-029's default graph drag mode, including mixed charts with cartesian traces.
- [ ] `backlog.md:1035` — Evaluate collision bounds that account for noncircular nodes without undermining large-graph performance.
- [ ] `backlog.md:1054` — Decide cluster nesting and link routing through group frames, and bound the allowed empty rank space.
- [ ] `backlog.md:1056` — Evaluate rank balancing after network simplex against the graph layout corpus.
- [ ] `backlog.md:1057` — Benchmark large cyclic layered graphs separately from DAGs and cap dummy-node growth or document the practical size limit.
- [ ] `backlog.md:1071` — Define repeated keyboard/pointer input during fold animation and test whether final intent is preserved.
- [ ] `backlog.md:1089` — Verify force parameter changes after manual node moves and document or fix frozen positions.
- [ ] `backlog.md:1091` — Decide which non-force arrangements can support free dragging without silently replacing their layout.
- [ ] `backlog.md:1103` — Inventory graph3d simulation, worker, LOD, bundling, drag and selection gaps under V2-E17.
- [ ] `backlog.md:1105` — Add or explicitly defer crossing reduction for graph3d layered layout.
- [ ] `backlog.md:1106` — Check graph3d node sizing during camera flight and settle the pixel/data sizing contract.
- [ ] `backlog.md:1126` — Review graph worker defaults only against execution in supported hosts, including strict CSP.
- [ ] `backlog.md:1129` — Compare large graph simulation budgets against the old loaded-machine 50k-node/200k-link measurement.
- [ ] `backlog.md:1131` — Keep or revise the link-bundling cap after a representative worker profiling pass.
- [ ] `backlog.md:1145` — BW-24 fixed target-only keyboard navigation. Chord ribbon gradient resolution and link outlines remain open.
- [ ] `backlog.md:1160` — Specify and implement facets and animation frames for cartesian Express graph builders and check graph3d separately.
- [ ] `backlog.md:1183` — Decide whether the commit-graph lane algorithm belongs outside the preset example. Keep current demo data deterministic.

### Carryover for verification release and docs

Use the release and docs gates in V2-G through V2-J, and V3-Y1 for the human accessibility audit.

- [ ] `plan.md:417` — Add or retire the sandbox's per-chart theme and wireframe toggles. DPR and background controls are already covered.
- [ ] `plan.md:629` — Give the sandbox a per-chart live-resource panel or document the supported inspection workflow.
- [ ] `plan.md:1014` — Audit the customization pages and add runnable examples for any cascade layer still missing one.
- [ ] `plan.md:1015` — Add the missing branded chart recreation examples to the design cookbook, or publish a narrower supported set.
- [ ] `plan.md:1602` — Extend round-trip coverage from sampled figures to every serializable gallery example. Identify imperative-only cases explicitly.
- [ ] `plan.md:1628` — Release holochart-py after the npm prerequisite and approved PyPI publication, tracked by V2-H1.
- [ ] `plan.md:1706` — Deploy and verify release-versioned docs routes and the latest release alias under V2-I2.
- [ ] `plan.md:1708` — Add the published docs version selector once versioned releases are served.
- [ ] `plan.md:1714` — Inventory seeded example helpers and datasets. Consolidate omissions without changing published example baselines unnecessarily.
- [ ] `plan.md:1721` — Add per-attribute backlinks from the generated reference to example usage. Existing per-trace links are sufficient for covered pages.
- [ ] `plan.md:1722` — Publish and verify generated plot-schema.json and figure JSON Schema as release assets, coordinated with V3-AG2.
- [ ] `plan.md:1727` — Keep the current page checks and add a browser pass that actually runs the documented examples and fails on rendering errors.
- [ ] `plan.md:1749` — Finish registry-generated reference additions and copy-name UI where missing.
- [ ] `plan.md:1753` — Compare the onboarding and migration tutorials with the original list and fill verified gaps.
- [ ] `plan.md:1754` — Extract and run tutorial code blocks in CI, with explicit exclusions for snippets that need external services.
- [ ] `plan.md:1760` — Keep internal link checks hard and evaluate a maintained dictionary for spellcheck plus external-link health.
- [ ] `plan.md:1764` — Verify generated llms.txt and llms-full.txt at the deployed docs paths. Keep content and publishing under V3-AG1.
- [ ] `plan.md:1810` — Record the SwiftShader geometry/interpolation caveat in the current visual-baseline workflow if it is not already documented there.
- [ ] `plan.md:1813` — Expand axe coverage across all chart families and use the V3-Y1 audit for browser and keyboard evidence.
- [ ] `plan.md:1824` — Finish the approved script-tag variants and verify them from public CDN URLs in V2-G4. The old four-file names were a proposal, not a release contract.
- [ ] `backlog.md:296` — Record the named real-device Safari/iOS and Firefox manual browser pass under V2-J1.
- [ ] `backlog.md:312` — Recheck Firefox's shader and shadow warnings on the supported browser matrix and file underlying issues if reproducible.
- [ ] `backlog.md:386` — Regression-test chart readiness and text fallback under restrictive CSP. Do not infer readiness from a drawn chart.
- [ ] `backlog.md:389` — Run the framework and SSR recipes in their actual hosts under V2-G3, not just typechecking.
- [ ] `backlog.md:392` — Reconcile the CSP guide with policies verified by actual builds, including text workers, fonts and inline styles.
- [ ] `backlog.md:465` — Audit internal declaration stripping and avoid making presently leaked declarations part of the stability promise.
- [ ] `backlog.md:470` — Track the remaining leaked internal types under V2-B3/V2-B8 with a fresh count, not the archived 123 as a current number.
- [ ] `backlog.md:472` — Review experimental-to-stable API classification before the plugin freeze.
- [ ] `backlog.md:475` — Keep chart.three.root experimental until the renderer-neutral contract explicitly covers it. Verify guidance uses the supported access path.
- [ ] `backlog.md:509` — Re-run strict axe and eliminate or document verified contrast exceptions, under V2-F5/V3-Y1.
- [ ] `backlog.md:526` — Schedule native-language review for Italian, Portuguese, German, French and Spanish.
- [ ] `backlog.md:527` — Audit untranslated 3D and hidden accessibility descriptions, toolbar and data table strings.
- [ ] `backlog.md:531` — Decide locale-specific Portuguese and Traditional Chinese strings versus explicitly documented fallbacks.
- [ ] `backlog.md:914` — Verify the geo/Express example baselines in the pinned Linux runner before changing any existing cross-platform policy.
- [x] `backlog.md:1133` — Chromium exercised both packaged graph workers under a strict same-origin CSP (V2-B2). The CSP guide documents the files and their hosting requirements.
- [ ] `backlog.md:1180` — The pinned runner passed 34 graph visual comparisons without baseline changes. The large 10,000-node case is excluded by its example tag and passed its interaction test. Geo visual verification remains open.
- [ ] `backlog.md:1182` — Include graph accessibility strings in the V2-F7 native-language review.
- [ ] `backlog.md:1185` — Verify provenance and usage terms for the Les Misérables fixture before treating attribution as settled for distribution.
- [ ] `backlog-site.md:835` — Complete human screen-reader and native 200% zoom reviews in V3-Y1. Automated accessibility checks are not a substitute.
- [ ] `backlog-site.md:842` — Record user-task results, current release-state checks, contributor guidance and ownership before site signoff.

## Suggested waves

**Queue review (2026-12-11).** V2-E1 supplies the first-frame and schema results for V2-E9–E13
and V3-W3. The December 11 property nightly passed. The browser nightly passed the interaction
and bundle jobs for Firefox and WebKit. V2-A3 verified the integration branch's shared-geo leak
fix locally and documented the reproducible WebKit teardown issue as the next browser follow-up.
V2-C1 has a local software-renderer gate and still needs a provisioned GPU runner and hardware
measurements. V2-B8 and V2-G2 depend on the remaining V2-B2 work. V2-A4 and V2-H1 still need
release-owner steps. V2-I1, V2-I2, and the local portions of V2-F5 and V2-J1 can advance in the
checkout. [Property nightly](https://github.com/holochart/holochart/actions/runs/48864040925)
and [browser nightly](https://github.com/holochart/holochart/actions/runs/48873365633).

**Queue update (2026-12-12).** V2-E3's local rendering and example audit are recorded above.
Live provider checks still need credentials or an updated overlay. V2-I2's migration tooling
is verified locally and the immutable docs archive remains open. V2-F5's automated keyboard
checks are complete and the human screen-reader pass is open. V2-I1 has both editors, samples
and example handoffs. Twenty StackBlitz handoffs wait for the next package release. The
unblocked draft pages in V2-I3 are next.

Up to four agents per wave, as in `backlog.md`. Items in one cell are independent of each other.

| Wave | Items                                                            | Notes                                                                |
| ---- | ---------------------------------------------------------------- | -------------------------------------------------------------------- |
| W0   | V2-A1, V2-A2, V2-B7 + V2-E2, V2-J2                               | Truth and hygiene. Small, and unblocks honest planning.              |
| W1   | V2-E1, V2-C1, V2-B1, V2-B5                                       | The two measuring tools and the refactor everything else leans on.   |
| W2   | V2-B2, V2-B4 + V2-B6, V2-B3, V2-A3                               | Contract changes. V2-B2 is the long pole; start it first.            |
| W3   | V2-B8, V2-G1 then V2-G2, V2-G3, V2-C8                            | Freeze, then wrappers on the frozen surface. Candidate beta (V2-A4). |
| W4   | V2-D1, V2-E3, V2-H1 then V2-H2, V2-I1                            | The four headline v2 features.                                       |
| W5   | V2-E13, E9, E11, E12, E10 (corpus order), V2-F5, V2-C3, V2-D3    | Parity depth and scale.                                              |
| W6   | V2-E4 + V2-E7, V2-E17, V2-F1 + V2-F2, V2-H3 + V2-H4              | Catalogue growth and authoring.                                      |
| W7   | V2-F6 + V2-F7, V2-C5–C7, V2-D2 + V2-D4 + V2-D5, V2-I2–I5 + V2-J1 | Finish. V2-C9 and V2-J3–J4 run alongside every wave.                 |

Critical path: V2-B1 → V2-B2 → V2-B8 → V2-G2, and V2-B1 → V2-D1 → V2-D3 → V2-H3. V2-E1 decides
the order inside W5 and should not wait.

## ID map: earlier backlogs to this one

| Earlier item                                               | Here                       |
| ---------------------------------------------------------- | -------------------------- |
| S3.1 corpus and importer                                   | V2-E1                      |
| S3.2 parity gaps                                           | V2-E9–E13, V2-E18          |
| S3.3 wrappers and web component                            | V2-G1, V2-G2               |
| S3.4 SVG export                                            | V2-D1, V2-D2               |
| S3.5 plugin API freeze                                     | V2-B8                      |
| S3.6 spikes C/D, ADR-004/005                               | V2-A2                      |
| S3.7 worker calc and memory pools                          | V2-B2, V2-C8               |
| S3.8 performance harness                                   | V2-C1                      |
| S3.9 playground                                            | V2-I1                      |
| S3.10 versioned docs and codemods                          | V2-I2                      |
| S3.11 split `chart.ts`                                     | V2-B1                      |
| S3.12 example attribute coverage                           | V2-I4                      |
| GEO9 tile maps                                             | V2-E3                      |
| GEO2–8, GEO10, G1–G10 residue                              | V2-E17                     |
| After 1.0: carpet, ternary, quiver, streamline, dendrogram | V2-E6, E4, E7, E7, E8      |
| After 1.0: WebGPU, OIT                                     | V2-C10, V2-C7              |
| After 1.0: image server, Arrow adapters, editable mode     | V2-D3, V2-G6, V2-F1        |
| After 1.0: shader hooks, post-processing, SSAO             | V2-K3                      |
| After 1.0: CSS-variable themes                             | V2-F6                      |
| After 1.0: 2.5D/3D extras, beeswarm, adaptive bins         | V2-E19                     |
| plan E16.7 OffscreenCanvas, E16.10 marker fast path        | V2-C11, V2-C3              |
| plan E14.11 3D performance                                 | V2-C6                      |
| plan LaTeX, camelCase converter                            | V2-E14, V2-G5              |
| PC04, PC05, PC13, PC22–PC26                                | V2-E2, G5, E14, E3–E7      |
| PC30 non-WebGL2 fallback                                   | Non-goal (decision 8)      |
| `research.md` HDR, video                                   | V2-K1, V2-K2               |
| SITE-22–28 residue                                         | V2-I5 (tracked, not moved) |
| Site: browser-to-Python events, static notebooks           | V2-H2, V2-H3               |

## How this was put together, and what was not checked

Four read-only audits covered the engine packages, the trace packages, the earlier planning
documents and everything around them (Python, docs, tests, CI). Nothing was built, run or
benchmarked for this file.

- **Checked directly against the tree at 1e5e4cd:** the `makeSubplots` rejection, the dead config
  flags, the modebar unsupported set, the disabled bench job, package and Python versions, pre
  mode, the `three` peer range, `chart.ts` line count, API report tag counts, and the stub page
  list.
- **Taken from the audits without re-reading every line:** the per-trace deferral notes and their
  line numbers, the residue line ranges in `backlog.md`, and the ADR conditions.
- **Taken from documents, not measured:** every performance number, the 540.0 kB bundle size, and
  coverage percentages. All timing figures come from one M1 Max.
- **Not looked at:** issue tracker or user demand. Priorities here follow Plotly parity and the
  project's own stated goals, not requests from users. V2-E1 is the first thing that would
  replace that guess with data.
- **Known soft spots:** trace maturity ("full" or "partial") was read from schemas and header
  notes, not from rendering. `config.edits.titleText` has matches in the source that were not
  traced to a reader, so V2-F1 may be one flag smaller than stated.
