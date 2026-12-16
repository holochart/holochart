> **Archived (2026-12-15): not the current plan.** Kept for history and for the story IDs that code and commits cite. Current work is in [backlog.md](../../backlog.md); see the [legacy index](README.md).

# Holochart v3 backlog

Two goals. First, give people a reason to pick Holochart over plotly.js or d3, and prove each
reason with evidence they can check. Second, make Holochart the charting library AI agents can
use best, and make this repository easy for coding agents to work in. Written 2026-12-06 against
commit 2f42238, which has about 670 uncommitted changed or new files on top of it
(`npm-release-preflight` branch).

`backlogv2.md` is still the engineering plan: contracts, the chart catalogue, export, wrappers,
Python. This file does not repeat its open items. Where a v3 epic needs a v2 item first, it says
so ("needs V2-D3"). Where v3 raises a v2 item's priority, the [ID map](#id-map-v2-items-this-file-depends-on-or-promotes)
records it.

**Where things stand**

- Plotly's figure format and function names, 40+ registered trace types, and 80% of plotly.js
  4.1.1's trace attributes and 73% of its layout attributes (`apps/docs/reference/plotly-compat.md:39`).
  Four trace types plotly.js lacks: `bar3d`, `chord`, `graph`, `graph3d`. `decisiontree` is new
  and not committed yet.
- One WebGL2 pipeline for 2D and 3D. Local measurements on an M1 Max: 1M markers pan at 60 fps,
  1M-point `scatter3d` orbits at 58–60 fps, a 256³ volume ray-marches at 60 fps
  (`docs/perf/gpu-benchmarks.md`). Two first-draw targets are missed (heatmap, surface).
- **No measured comparison with plotly.js or d3 exists.** Nothing in `tools/bench/` runs plotly.js,
  and no docs page compares speed, bundle or features. Every "faster than Plotly" claim is a guess.
- Accessibility is ahead of both alternatives on paper: a hidden DOM description, generated
  summaries in several languages, data tables, keyboard navigation per chart family, the Safe
  palette and patterns (`apps/docs/guides/accessibility.md`). It has not been tested with a screen
  reader by a user who relies on one.
- **What agents can use today**, though none of it was designed for them: `validate()` returns
  issues with a path, an expected value and a "did you mean" suggestion
  (`packages/core/src/validate/issues.ts`); `chart.describe()` returns the chart as text; figures
  can reference named `datasets` columns as `'@column'`; `styleRules` replace JavaScript style
  functions with JSON; `chartToJSON` and `figureFromJSON` round-trip a figure.
- **What agents cannot use:** there is no `llms.txt` (V2-I5, not started). The full attribute
  schema, `apps/docs/public/plot-schema.json`, is 2.2 MB, roughly half a million tokens, in
  Plotly's schema dialect rather than JSON Schema. The copy in `packages/core/src/generated/` has
  `"traces": {}`. Rendering needs a browser and a `document`, so an agent cannot draw a chart and
  look at it without driving a browser. There is no CLI, no MCP server, and no Node API for
  validation that does not need the registry wired up by hand.
- **This repository is hard for a coding agent to navigate.** It has no `AGENTS.md` or
  `CLAUDE.md`. Seven planning documents sit at the root or in `docs/` (`plan.md`, `research.md`,
  `backlog.md`, `backlog-site.md`, `backlogv2.md`, `docs/plotly-parity-backlog.md`, and now this
  file), with no page that says which is current. Eight leftover agent worktrees sit in
  `.claude/worktrees/`, each with its own copy of the planning documents, which pollute searches.

| Legend  | Meaning                                                                         |
| ------- | ------------------------------------------------------------------------------- |
| P0      | The case for Holochart, or for using it from an agent, does not hold without it |
| P1      | Planned; may slip to a following minor                                          |
| P2      | Stretch or exploratory; start only when its condition is met                    |
| S, M, L | Hours; a day or two for one agent; a multi-agent wave (as in `backlog.md`)      |
| XL      | Several waves. Split into stories before starting                               |

---

## Part I — Why Holochart

### The pitch, and what backs it today

Holochart should not be sold as "a faster Plotly". It reads Plotly's figures, so a Plotly user
loses almost nothing by switching, but the reason to switch has to be something Plotly cannot do.
Five reasons hold up. The tracks below make each one true everywhere and provable.

| #   | Reason                                                                                      | Against plotly.js                                                                     | Against d3                                                                      | Evidence today                    | Track |
| --- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------- | ----- |
| 1   | **Scale without a mode switch.** Every trace is GPU-instanced; there is no `scattergl`.     | Most Plotly 2D traces are SVG; only some have a GL variant, each with its own limits. | d3 leaves canvas or WebGL to you; SVG stalls in the tens of thousands of nodes. | Own benchmarks only, one machine  | W, S  |
| 2   | **2D and 3D are one chart.** Extrude, tilt and light any 2D chart; mix in three.js objects. | Plotly's 3D is a separate scene type with separate hover, axes and look.              | d3 has no 3D.                                                                   | Built (`layout.view3d`, `depth`)  | D     |
| 3   | **Accessible by default.** Summaries, tables, keyboard access and announcements, localized. | Plotly charts are close to opaque to screen readers.                                  | d3 gives you nothing; you build it all.                                         | Built; not tested by AT users     | Y     |
| 4   | **Drop-in for Plotly figures, in JS and in Python.** Same JSON, same function names.        | It is the same API, so the cost of trying Holochart is close to zero.                 | A declarative figure replaces data joins, axes, legends and interaction code.   | 80% of trace attributes, measured | W, P  |
| 5   | **Made for agents.** Validated, describable, token-cheap figures, with tools to check them. | Plotly's schema is huge and its errors are silent.                                    | An agent writing d3 writes a program and cannot check it without a browser.     | Foundations only                  | AG    |

Where Plotly and d3 still win, and the docs should say so (V3-W2): print and vector output (no
SVG export until V2-D1), browsers without WebGL2 (decision 8 of `backlogv2.md` keeps that a
non-goal), Dash and the wider Plotly ecosystem, maturity and community size, and d3's unlimited
freedom for bespoke one-off graphics.

## Decisions for the owner

Recommendations first.

1. **Lead with reasons 1, 2 and 5; treat 3 and 4 as "and also".** Scale and the 2D↔3D continuum
   are what screenshots and benchmarks can show. Being the most agent-friendly charting library
   is a position no competitor holds today and the one that compounds: every chart an agent
   writes is a user acquired. Drop-in compatibility lowers the cost of trying it but is not a
   reason by itself.
2. **Publish benchmarks against plotly.js and d3, including the ones Holochart loses.** A
   comparison that only shows wins will not be believed. Hold the head-to-head page (V3-W1) until
   the heatmap first-draw target (V2-C2) is met or explained.
3. **Ship the agent tools as separate packages: `@mk7s/holochart-cli` and `@mk7s/holochart-mcp`.**
   Neither may touch the 542 kB bundle budget. Both depend on headless rendering (V2-D3), which
   this file promotes to P0.
4. **Use headless Chromium for server-side rendering first.** Rendering in Node without a browser
   (headless-gl, or a Canvas-free path after V2-D1) is the better end state but a much larger
   project. A Playwright-driven renderer reuses the code that already runs in CI, and it is
   enough for an agent to see what it drew.
5. **Make the JSON Schema export the single source for agents.** `llms.txt`, MCP tool schemas,
   agent skills and the playground's completion should all be generated from the attribute DSL,
   as the docs reference already is. Nothing written by hand that can drift.
6. **Measure agent success with an eval, not anecdotes.** V3-AG9 decides which agent work is
   worth doing, much as V2-E1's corpus decides parity order.
7. **WebXR stays a spike.** It fits the name, but no user has asked for it. V3-D4 is P2.

---

## Track W: make the case

The work that turns the five reasons into pages a sceptical engineer would accept.

| ID    | Item                                                  | Pri | Size | Needs        |
| ----- | ----------------------------------------------------- | --- | ---- | ------------ |
| V3-W1 | Head-to-head benchmarks against plotly.js and d3      | P0  | L    | V2-C1        |
| V3-W2 | "Why Holochart" and "When not to use Holochart" pages | P0  | S    | V3-W1        |
| V3-W3 | Plotly drop-in, measured: corpus pass rate and a shim | P0  | M    | V2-E1        |
| V3-W4 | Finish "Coming from d3" and "Coming from Chart.js"    | P1  | S    |              |
| V3-W5 | Showcase demos that only Holochart can draw           | P1  | M    | V3-S2, V3-D1 |

### V3-W1 — Head-to-head benchmarks against plotly.js and d3 · P0 · L · 🟡 Partly done (2026-12-13)

Evidence: `grep -ril plotly tools/bench/src` finds nothing. `docs/perf/gpu-benchmarks.md` measures
Holochart against its own targets only, and notes the machine was under load.

- [x] Add plotly.js (pinned, `plotly.js-dist-min`) and a d3 baseline to `tools/bench` as
      comparison runners. For d3, use both an idiomatic SVG chart and a hand-written canvas
      chart, so the result is not "d3 SVG is slow". `tools/bench/src/compare/`: plotly.js 4.3.1
      and d3 7.9.2 are fetched with `npm pack` and checked against pinned integrity hashes, not
      added to the lockfile. Plotly runs both as `scatter` (SVG) and `scattergl`.
- [x] Scenarios: scatter 10k / 100k / 1M / 10M, line 1M, heatmaps 1,000² and 4,096²,
      candlestick 50k, 3D scatter 100k / 1M, surface 512², 24- and 200-chart dashboards,
      a 5 s stream at 20 samples per frame, and a 60 s stream at 1,000 samples per second.
      Run the two new stress scenarios with
      `pnpm bench:compare --only heatmap-4k --only stream-1k-60s`. The sustained stream groups
      samples by elapsed time, catches up after missed frames, and records the number sent.
- [x] Measure first draw, steady pan and zoom fps, hover latency, JS heap, GPU memory where
      available, and bytes shipped (gzip and brotli). **Done:** first draw, drag and wheel fps
      from real Playwright mouse input, settle time after the input, JS heap growth, WebGL
      contexts lost, append time, bytes fetched (raw, gzip, brotli), and pointer-to-hover-event
      latency for Holochart and Plotly.js on heatmaps, scatter and lines. The first hover response
      includes any startup retries while the spatial index builds. Warm probes measure the
      subsequent event timings. Linux reports resident GPU-process memory by DRM region when
      the driver exposes it. A run fails if the chart does not visibly change under the drag.
      D3 measures the fixture's hit-test event. The benchmark also samples 3D surfaces and
      point clouds, dense candlesticks, the first chart in each dashboard, and streams before
      the appends begin.
- [ ] Run on at least three machines: an M-series Mac, a Windows laptop with integrated graphics,
      and a mid-range Android phone (after V2-J1). Publish raw JSON next to each page. **Done:**
      one Linux desktop (Radeon RX 9070 XT, Chrome 157), raw JSON in
      `docs/perf/comparison.json`. That run was on a busy machine; rerun it idle.
- [x] One command reproduces everything: `pnpm bench:compare` (`--only`, `--library`, `--runs`;
      `BENCH_CHANNEL=` for Playwright's Chromium instead of Google Chrome).

Local verification on the Radeon RX 9070 XT (2026-12-12) completed the 4,096² heatmap in
Holochart, Plotly.js and D3 Canvas. All five streaming implementations received exactly
60,000 samples in a 60-second run. Holochart and Plotly.js answered all 48 heatmap hover
probes across the two grid sizes. The reports stayed in the local check directory because
the machine was busy. Reference-device measurements remain open.

**Hover and GPU counters (2026-12-13).** Google Chrome 157 on the RX 9070 XT answered all 120
warm hover probes across the 10,000- and 1,000,000-point scatter, 1,000,000-sample line and
1,000² heatmap runs. Holochart needed 1.81 seconds for the first scatter response and 1.09
seconds for the first line response at 1M samples on the busy host. Each run sampled the browser
GPU process before and after its first draw, and the D3 SVG and Canvas smoke runs also recorded
resident memory. The report keeps VRAM and GPU-mapped system memory separate and includes the
compositor's buffers. Raw runs are in the local check directory. Reference-device acceptance
remains open. [Linux DRM usage counters](https://www.kernel.org/doc/html/latest/gpu/drm-usage-stats.html#memory).

**D3 and candlestick hover (2026-12-13).** D3 SVG and Canvas fixtures use the same
occupied-point probes. Scatter builds a screen-space index on first hover, line finds the nearest
visible sample in its sorted X data, and heatmap uses the cell under the pointer. Nine complete
fixture runs answered 108 of 108 warm probes, including the 4,096² heatmap. A separate 10M-point
Canvas run answered all 12 warm probes after a 724 ms first hit. The standard combined run could
not verify visible drag at that size on the busy host. Both 50,000-bar candlestick runs answered
12 of 12 probes with X-aligned hover. These are local Chromium runs on the RX 9070 XT. The D3
latency includes hit testing without tooltip drawing.

**Remaining hover fixtures (2026-12-13).** Colored pixels in each rendered 3D scene give the
pointer occupied locations without assuming that Holochart and Plotly.js use the same camera.
Both engines answered all 72 warm probes on the two 3D scatter sizes and the 512² surface.
Dashboard and stream runs answered all their warm probes. The 100M-point density scatter and
10M-point D3 Canvas fixtures both answered 12 of 12 warm probes and visibly redrew during the
drag after the benchmark ensured its first move changed the pointer position. Those runs were
on the busy Linux desktop.

**Full local matrix (2026-12-13).** One Chromium pass on the RX 9070 XT completed all 53
library and fixture combinations across 17 fixtures. All 53 recorded a first hover
response and answered 636 of 636 warm probes. Each of the five sustained-stream variants
processed all 60,000 samples at the configured rate of 1,000 per second. The 10M-point
Canvas run completed the standard drag at 1.9 fps. Plotly's WebGL dashboard lost contexts
at 24 and 200 charts, while the first chart still answered its hover probes. The
one-minute system load rose from 5.34 to 57.68 on 32 logical CPUs. This run verifies
fixture coverage on the local desktop. The reference devices and public comparison
remain open.

Acceptance: `docs/perf/comparison.md` and a docs page show every scenario with all three
libraries, the losses included, generated by the script and dated.

Found while doing it, not fixed:

- Holochart's first draw is the slowest of the five on small charts: about 200–570 ms where
  Canvas 2D takes 30–100 ms. It is a fixed start-up cost, not data size (it barely grows from
  10k to 1M points); where it goes (shaders, fonts, the script) is not measured yet. A follow-up for V2-C2.
- A 0.9 s settle after wheel zooming a 10k scatter, seen in one smoke run, did not reproduce:
  the three-run median is 33 ms, the same as every other library.
- Holochart pans 10M points at about 36 fps where Plotly's `scattergl` keeps 59 fps (after a
  35 s first draw against Holochart's 2 s). Candidate for V3-S1.
- Holochart's JS heap grows more than d3 Canvas's on 1M points (85 MB against 28 MB scatter,
  64 MB against 16 MB line), though far less than Plotly's WebGL trace (262 MB, 228 MB).
- On the 10k scatter Holochart's drag measured 37 fps against 54–60 fps for the others, but
  44 fps at 100k and 57 fps at 1M: probably noise from the loaded machine. Recheck idle.

### V3-W2 — "Why Holochart" and "When not to use Holochart" pages · P0 · S · ✅ Done (2026-12-06)

- [x] A "Why Holochart" page with the five reasons above, each linked to its evidence: a
      benchmark, a live example or a test. No claim without a link.
      `apps/docs/getting-started/why-holochart.md`.
- [x] A "When not to use Holochart" section on the same page: no WebGL2, vector or print output
      needed today, Dash apps, bespoke d3-style graphics, and the trace types listed as Missing in
      the compatibility table. Also: few small static charts, where Holochart's first draw loses.
- [x] A feature matrix: Holochart, plotly.js, d3, Chart.js, ECharts. Rows are capabilities, not
      marketing words. Each cell links to its source. Review it on every minor release. Claims
      about other libraries were checked against their own docs on 2026-12-06; script size is
      measured for plotly.js and d3 only.
- [x] Link the page from the README's first paragraph and the docs home page.

The benchmark links point at `docs/perf/comparison.md` on GitHub, which 404s until it is pushed.

### V3-W3 — Plotly drop-in, measured: corpus pass rate and a shim · P0 · M · 🟡 Partly done (2026-12-12)

The 80% figure counts attributes, not charts. A user wants to know whether their chart works.

- [ ] Publish the proportion of Plotly.js mocks that render without errors and within a visual
      tolerance, per trace type. Update it on every release. The December 12 pinned Chromium
      run covered 1,308 mocks and 47 authored trace types. At a 2% pixel tolerance, 19 mocks
      passed (1.5%), 1,105 exceeded the tolerance and 184 were unscored. The same run passed the
      first-frame baseline and reached the first frame for 1,289 mocks. The per-trace table is
      in the [compatibility reference](../../apps/docs/reference/plotly-compat.md#figure-corpus).
      The release workflow attaches Markdown and JSON reports. The first hosted run remains open.
- [x] `@mk7s/holochart/plotly`: a default export shaped like the `Plotly` object
      (`Plotly.newPlot`, `Plotly.react`, `Plotly.Plots.resize`, `gd.on('plotly_click')`), so a
      migration is a change of import. List what the shim cannot cover.
      `packages/holochart/src/plotly.ts` and its test; documented in "Coming from Plotly". Ids or
      elements in, the element out, `gd.on/once/removeListener/removeAllListeners`,
      `gd.data/layout/_fullData/_fullLayout/_context`, `validate`, `Plots.resize`, `Fx`. API
      report `api-reports/holochart-plotly.api.md`; changeset `.changeset/plotly-shim.md`.
- [x] The [playground](../../apps/docs/playground/index.md) accepts Plotly JSON, shows the conversion
      report and full pre-conversion validation diagnostics, and previews both charts (V2-I1).
      Staged Chromium verified both renderers and the converted share link.

**Classic alias check (2026-12-13).** The two 100,000-point PNG captures matched after the
software-rendered fixture ran for 66 seconds. Its timeout is now 120 seconds.

**First-frame follow-up (2026-12-13).** V2-E13's `insiderange` support brought the pinned
1,308-figure corpus to 1,026 clean first frames. The complete local run passed the regression
gate. [Plotly compatibility report](../../apps/docs/reference/plotly-compat.md#figure-corpus)

**Geographic marker directions (2026-12-13).** V2-E9's `scattergeo` update brought the corpus
to 1,030 clean first frames. Four standalone geo fixtures cleared their validation diagnostics.
The complete corpus passed its regression gate.
[Plotly compatibility report](../../apps/docs/reference/plotly-compat.md#figure-corpus)

### V3-W4 — Finish "Coming from d3" and "Coming from Chart.js" · P1 · S · ✅ Done (2026-12-06)

Evidence: `apps/docs/getting-started/from-d3.md` and `from-chartjs.md` are `status: stub`.

- [x] Write both. For d3, answer "what do I lose?" with the escape hatches: style functions,
      `styleRules`, d3-format strings (ADR-006), custom traces, and three.js objects (V3-D2).
- [x] Port three classic d3 examples (a zoomable time series, a force graph, a choropleth) and
      show the code side by side. The zoomable time series is side by side; the force graph,
      choropleth and focus-and-context chart embed the existing gallery examples.

### V3-W5 — Showcase demos that only Holochart can draw · P1 · M · ✅ Done (2026-12-06)

The demos in `apps/docs/demos/` (election, OpenRouter, live weather, airline globe) show breadth.
Add three that show the reasons:

- [x] Ten million taxi trips, panned and filtered live (reason 1): `demos/taxi-trips`. A seeded
      city (`city.mts`) sorted by pickup hour, so an hour filter is a `subarray` handed to
      `restyle`; the map is one scatter trace with `marker.aggregate: 'auto'`.
- [x] A 2D bar chart race that tilts into 3D at the end and back (reason 2): `demos/bar-race-3d`,
      51 weeks of the OpenRouter snapshot as frames, then a `view3d` frame. It found a runtime bug,
      fixed: held traces in interrupted frame transitions stayed at the first frame
      (`.changeset/held-tracks-interrupted.md`).
- [x] A market dashboard with 50 live-updating charts on one page (reasons 1 and 4):
      `demos/market-wall`, 48 streaming candlestick cards, an index and a treemap; 5 WebGL
      contexts.
- [x] Each demo links to its source and shows a transcript of what `describe()` says
      (`examples/_lib/transcript.ts`, refreshed while open).
- Pages are under "Showcases" in the demo directory, in a terminal style (`pageClass: hc-ascii`,
  `theme/ascii.css`, `demos/components/AsciiBanner.vue`). The gallery has no thumbnails for them
  (they are live, tagged `no-visual-test`), so their cards use text-art previews.

---

## Track S: scale nobody else offers

Reason 1. Holochart is already fast at 1M points; these items make "big and live" its home turf.

| ID    | Item                                                       | Pri | Size | Needs        |
| ----- | ---------------------------------------------------------- | --- | ---- | ------------ |
| V3-S1 | 10M–100M points: GPU aggregation and level of detail       | P0  | XL   | V2-C3, V2-C4 |
| V3-S2 | Streaming as a first-class API                             | P0  | L    | V2-C5        |
| V3-S3 | Columnar input without copies: Arrow, Parquet, DuckDB-Wasm | P1  | L    |              |
| V3-S4 | Hundreds of charts on one page                             | P1  | M    | V2-C8        |
| V3-S5 | The whole chart off the main thread                        | P2  | L    | V2-C11       |

### V3-S1 — 10M–100M points: GPU aggregation and level of detail · P0 · XL · 🟡 Partly done (2026-12-13)

V2-C3 (marker density aggregation) is P1 in v2. Here it is the headline.

- [x] Scatter: `marker.aggregate: 'auto' | 'density'` bins points on the GPU into a count
      texture at screen resolution (float, half-float or 8-bit, whichever the device can blend),
      colours it with `marker.colorscale` on a log scale, and in `'auto'` switches back to markers
      as the user zooms in (`marker.aggregatethreshold` points per pixel, with hysteresis).
      The code is a lazy chunk, `packages/traces-basic/src/scatter/density.ts`, of about
      3.5 kB min+gz, loaded only by traces that set `aggregate`. Tests in `density.test.ts`; example
      `examples/scatter/density.ts`; documented in the performance guide; changeset
      `.changeset/marker-density.md`.
- [ ] GPU binning for `histogram2d`. The current CPU and worker paths also return bin ranges and
      source indices for hover and tables. A GPU path still needs equivalent results and a
      measured win after transfer and readback.
      A local 256 × 256 WebGL2 count probe matched all CPU bins for 1M and 10M Float32 pairs.
      With 10M pairs, the median of three warm counts on the RX 9070 XT was 37 ms for GPU
      upload, draw and readback and 71 ms for direct CPU counting. On the Raphael integrated
      GPU those medians were 186 ms and 61 ms. The probe used explicit uniform bins and
      measured counts alone. Keep the CPU and worker paths while testing full-result parity.
      **Result parity probe (2026-12-13):** WebGL2 transform feedback supplied each sample's
      cell for an explicit 256 × 256 uniform grid. With finite-value checks in the shader, the
      probe matched CPU cell values, ordered source indices, extents and the statistics used for
      hover ranges on 1M and 10M Float32 pairs. At 10M, the median across three warm comparisons
      was 338 ms with GPU classification and readback versus 246 ms on the CPU with the
      RX 9070 XT active. With the Raphael integrated GPU, the medians were 347 ms and 269 ms.
      Both runs still built the source index and hover data on the CPU. The GPU path missed the
      performance criterion on both devices, so the chart keeps the native and worker paths.
- [x] Weighted `densitymap` already accumulates kernels on the GPU. It now writes coordinates
      and weights directly into a single typed upload buffer. For 10M contributing samples with
      a shared radius, the packed attribute shrank from 160 MB to 120 MB. In three local Node
      runs, median peak RSS growth while constructing the layer fell from 859 MiB to 115 MiB
      after allocating the input arrays. Those measurements cover buffer construction.
      All 41 Chromium tile-map checks passed. Firefox and WebKit each passed the four
      weighted-density and per-sample radius cases on float and RGBA8 targets.
      All five focused headless map checks and the 65 size gates passed. The lazy density
      renderer measures 2.57 kB against a 3 kB cap.
- [x] Page `densitymap` GPU uploads above 16,777,216 input samples. Four reusable slots hold up
      to 64 MiB across positions, weights and per-sample radii. Contiguous blocks outside the
      camera view are skipped. The input and calculated coordinates stay in browser memory.
- [x] Bring automatic marker-to-density switching to `scattermap`.
- [x] Level of detail for lines already existed (`line.simplify`, min/max per pixel column, the
      lazy `line-lod` chunk), so no new work.
- [x] Hover on 1M+ points no longer stalls the first pan. The spatial index builds in the
      background (`spatial.ts`, `backgroundIndex`), in the scatter worker since ADR-031. Until it
      is ready, hover returns nothing.
- [x] Closest hover on a 2D scatter density pixel reports its sample count before position
      paging starts. For bins up to 32,768 samples, events include the source row indices and
      click-to-select can select all of them. Crowded bins keep the count and bound the selection
      list. Chromium verified the label, sample selection, and the return to marker hover.
      Moving fill hit-testing into the existing lazy fill chunk kept the core-plus-scatter
      bundle within its 163.75 kB limit. All 53 size entries passed.
- [x] Closest hover on paged density reads one pixel from the existing GPU bins asynchronously.
      The payload includes the count, whether it reached the texture's precision limit, and
      the pixel coordinates. Chromium verified both counts and a fresh bin after zooming with
      16,777,217 points. Paged hover still builds no spatial index.
- [x] Box and lasso on unpaged 2D scatter density report selected counts per visible pixel in
      `selected.bins`, alongside the source rows in `selected.points`. Chromium verified
      a two-sample box selection and a lasso spanning two occupied pixels. The 20 focused
      interaction tests and the density visual check passed. All 53 size checks passed,
      with core-plus-scatter at 163.74 kB against its 163.75 kB limit.
- [x] Box and lasso on paged 2D scatter density read occupied pixels asynchronously from
      the GPU count texture. Shift gestures combine the retained shapes and count overlap
      once. Rapid edits coalesce and superseded selections discard their results.
      Chromium verified the box, Shift-lasso and retained-shape edit with 16,777,217 points.
      A script-tag probe verified the box count at the same size. Handling paged results
      in the existing lazy density module kept all 53 size checks within budget. The full
      Chromium interaction suite passed 696 tests with two skipped.
- [x] Click-to-select on a paged density pixel reports its count in `selected.bins`.
      Chromium checked clicks before and after hover with 16,777,217 points and confirmed
      that an empty pixel clears a retained selection. All 20 focused interaction tests and the
      density visual check passed. The classic script returned the clicked bin with zero source
      rows. The core-plus-scatter bundle measured 163,746 bytes against its 163,750-byte limit.
      The full Chromium interaction run passed 695 tests and skipped two. The graph worker
      byte-comparison case timed out during browser context setup and passed on its own.
      The full visual run passed 968 examples and skipped 105. Its one failure, `decisiontree/light`,
      had the same 17,275-pixel difference reproduced on pre-density commit `4c108791`.
- The full Chromium interaction run for unpaged hover passed 693 tests with 2 skipped.
- [x] Scatter density pages position buffers by visible range above 16,777,216 points. It keeps up
      to 64 MiB of GPU position buffers per trace and skips pages outside the view. The full source
      still lives in browser memory. Above this threshold, `'auto'` stays in density mode instead
      of uploading all points as markers, and point interaction does not build a full spatial
      index. The explicit `scatter-100m-density` benchmark in `tools/bench` exercises the paged path.

Acceptance: the V3-W1 10M scenarios run at ≥ 50 fps pan on the M-series machine and ≥ 30 fps on
the integrated-graphics laptop; 100M runs on the M-series machine. These reference-device
checks remain open.

**Density-map paging (2026-12-13).** A 16,777,217-row browser fixture kept weighted density and
per-sample radii through zoom, rotation and restyling. It matched the small reference figure
and stayed within 64 MiB of GPU buffers. Three paired Node runs with 16,777,217 contributing
points brought median incremental RSS during layer construction from 195 MiB to 2.5 MiB.
The Node measurement starts after allocating the inputs and ends before any WebGL upload.
All 42 Chromium map cases passed. Firefox and WebKit in the pinned Linux image each passed
the five density cases, including the paged fixture. The five Chromium headless tile-map
checks passed. The paging chunk measures 1.12 kB against a 1.5 kB cap. The ordinary density
renderer measures 2.90 kB against 3 kB, and the headless tile-map add-on measures 82.91 kB
against 83 kB. Scoped verification passed 73 unit tests. The API reports and bundle limits passed.

**Scatter-map aggregation (2026-12-13).** `marker.aggregate: 'auto'` switches between GPU
density and markers using the estimated visible point count per CSS pixel of map area. It
returns to markers at half the configured threshold. `'density'` keeps the surface visible.
Chromium checked the threshold in both directions while panning, zooming, rotating and
tilting, as well as individual hover after the markers returned. A separate Chromium replay
with 16,777,240 samples matched both zoomed views of a small unit-weight reference figure.
The paged trace reused four 12 MiB position buffers. All 43 Chromium map cases passed. Firefox
and WebKit passed the switching case. The packaged headless renderer matched a unit-weight
`densitymap` and loaded Maki icons on demand. All 121 size limits passed. The tile-map ESM
entry is 141.99 kB against its 142 kB cap, the optional switching code is 1.16 kB against
1.5 kB, and the initial headless map script is 25.11 kB against 83 kB.
The Chromium bundle run passed 100 cases and skipped the native slide clipboard case.
The classic GL-alias case hit a font-loading deadline in that run and passed on a single-worker
retry. The scatter density visual comparison passed.

Local integrated GPU check (2026-12-13). The 10M density view on Linux with Radeon 610M
and Chromium 159 panned at 57.7, 58.3 and 37.7 fps across three runs. Median wheel-zoom
was 21.6 fps, and median post-drag settle was 1.06 s. These are desktop measurements taken
while the host was busy. The raw reports are retained in the local check directory.

Measured 2026-12-06 on the Linux dev machine while it was busy (load average above 40). Not the
reference machines, so the numbers are not published:

- New `scatter-10m-density` scenario in `tools/bench`, 3 runs: drag 60, 50 and 60 fps (median 60).
- 10M plain markers: drag 39, 39 and 55 fps.
- Wheel and settle were too noisy to quote.
- `tools/bench` gained `--profile <dir>`, which writes a CPU profile of each drag.

Follow-up, 2026-12-07, one run each on Linux / Radeon RX 9070 XT. The 10M density case panned at
54.5 fps. The X-ordered 100M paged case drew in 10.35 s, panned at 8.2 fps and wheel-zoomed at
3.0 fps. This verifies that it runs without losing the context, but not the reference hardware
acceptance or a smooth full view at 100M. Run the large case explicitly with
`pnpm bench:compare --only scatter-100m-density --library holochart`.

### V3-S2 — Streaming as a first-class API · P0 · L · ✅ Done (2026-12-12)

Today streaming means `extendTraces` with `maxPoints` (`apps/docs/guides/performance.md:112`),
and append without recalculation exists for prices only (`.changeset/price-append-calc.md`).

- [x] `streamTrace(chart, traceIndex, options)` from `@mk7s/holochart-runtime` and
      `@mk7s/holochart` returns a writer with `push`, `write` (columns), `flush`, `pipe` and
      `close`, and a ring buffer of `maxPoints`. It is a standalone function, not
      `chart.stream()`, so charts that never stream don't carry it. It works for any trace that
      `extendTraces` can grow. `packages/runtime/src/stream-writer.ts` and its test; example
      `examples/line/stream-writer.ts`; changeset `.changeset/stream-writer.md`.
- [x] Adapters: `pipe()` takes an async iterable or any message source (a WebSocket and
      `EventSource` both fit), with an optional `parse`. Back-pressure: samples that arrive
      between frames are coalesced into one `extendTraces` call per frame.
- [x] Axes follow the data in the same frame as the append. A numeric `window` slides x.
      The `windows` option sets x and y independently. A numeric width slides to the newest sample,
      and `'grow'` keeps the current extent and includes each appended batch. Unit tests cover
      date windows, reversed secondary axes, ring buffer trimming, and writers sharing an axis.
- [x] Live accessibility: `announce` keeps a polite live region that updates at most every 15 s
      by default, with a custom `format`. `stream.refreshSummary()` flushes buffered samples and
      updates the accessible summary on request, canceling the scheduled refresh.

The 33 focused unit tests, 11 Chromium interaction tests, four visual baselines and all 53
size checks passed. The public API report records the two writer additions.

Incremental append for additional trace types and the price-chart latency target are tracked
in [V2-C5](backlogv2.md#v2-c5--incremental-append-beyond-scatter--p1--m).

### V3-S3 — Columnar input without copies: Arrow, Parquet, DuckDB-Wasm · P1 · L · Done (2026-12-07)

Core figures now accept Arrow tables directly, independently of the Express adapter.

- [x] `datasets` accepts Arrow tables. Compatible non-null single-chunk numeric vectors are
      shared as typed-array views. Chunked and encoded columns may need a copy or conversion.
      Scatter reuses untransformed Float64 coordinates through calc as well.
- [x] Parquet recipe in the data formats guide and the `scatter/parquet-duckdb` browser example.
- [x] PyArrow and Arrow-backed Polars datasets send compatible values buffers directly through the
      binary notebook protocol. Aligned browser payloads are used as typed-array views.

### V3-S4 — Hundreds of charts on one page · P1 · M · ✅ Done (2026-12-06)

Browsers cap live WebGL contexts at around 16. The shared renderer (ADR-023) avoids the limit.

- [x] Prove it: a 200-chart dashboard example with first draw and scroll fps in V3-W1.
      Example `examples/demos/dashboard-200.ts`: 200 live charts in a scrolling grid. New
      `dashboard-200` scenario in `tools/bench` (`scroll: true`, `--scroll <ms>`). The report has a
      scroll fps column for dashboards.
      Measured once on 2026-12-06 on the Linux dev machine while it was busy (load average 26),
      not on the reference machines, so the numbers are not published: - Holochart: first draw 2.5 s, scroll 60 fps, 0 contexts lost. - plotly.js: first draw 10.5 s, scroll 34 fps. - plotly.js WebGL trace: first draw 8.3 s, 384 contexts lost.
- [x] Charts off-screen release GPU memory and redraw on scroll, without the user doing anything.
      `config.offscreen` defaults to `'release'`; `'pause'` and `'draw'` are the alternatives.
      `RenderRoot` uses an `IntersectionObserver` with a quarter-viewport margin. Out of view
      it draws no frames, and after 10 s it disposes the GPU buffers of its geometry; three
      uploads them again on the next frame. Tests in `render-root.offscreen.test.ts`.
      In the example, the shared renderer went from 930 geometries to 14 after release, and to
      70 after scrolling one screen back in.
- [x] `apps/docs/guides/dashboards.md` "Still to come" items closed or moved here. Streaming is
      closed (V3-S2 and the example). The rest are open here:
  - [x] Subplots in one chart versus many separate charts (docs, BW-40).
  - [ ] A grid layout helper.
  - [ ] Linked interactions across charts: shared zoom, cross-filtering.
  - [x] Responsive sizing guidance for dashboards (docs, BW-40).
- Size: about +0.3 kB min+gz on every bundle. The ADR-031 change then took 0.12 kB back
  (5.6 kB from the IIFE), so "full ESM retains 3% working room" passes again.
- [ ] Not done: off-screen charts still compute and draw their first frame. Deferring the first
      draw of charts created out of view would cut first draw further.

### V3-S5 — The whole chart off the main thread · P2 · L · 🟡 Gate measured, rendering stays parked (2026-12-06)

Calc already runs in a worker for several traces. Moving rendering to an `OffscreenCanvas`
(V2-C11) keeps a busy app responsive. Start after V3-W1 shows main-thread time is the limit.

Gate measured 2026-12-06. The answer is no for rendering and yes for one piece of JavaScript.
Details in [ADR-031](../adr/031-rendering-stays-on-the-main-thread.md), accepted.

- CPU profiles of 3 s drags (`tools/bench --profile`): the main thread is 69–86% idle at
  1M points, and GL calls stay under 1% everywhere.
- At 10M points it is 1% idle. The hover index built in main-thread slices (V3-S1) takes
  2.9 s of the 3.2 s.
- With `config.worker: 'auto'` the 10M drag is 83% idle. But first draw went from 1.7 s to
  6.4 s, because the calc moves and its input is copied too.

- [x] Owner decision on ADR-031 (accepted 2026-12-06): the hover index of 1M+ point traces is
      built in the scatter worker regardless of `config.worker`. Where no worker can be
      created, the worker host's sliced fallback builds it. `spatial.ts` `spatialForHover` calls
      `spatialInWorker`; tests in `spatial.background.test.ts`. A build for arrays a calc no
      longer holds is dropped and redone; before this fix, hover never recovered after such a
      swap. The script-tag build loads the client beside the script
      (`scripts/build/basic-script-worker.ts` now also rewrites `spatial.ts`).
      Measured once on a loaded machine (load average 38), main thread idle during the drag: - 10M markers: 84%, up from 1%. - 10M with density: 75%, up from 1%.

      Drag fps did not improve in that run (39 and 57 fps); it needs a rerun on a quiet machine.

- [ ] Rerun the profile table on the V3-W1 reference machines.
- Parked: `OffscreenCanvas` rendering. Reopen only if a profile shows GL submission above
  about 25% of a frame.

---

## Track D: depth — the 2D↔3D continuum

Reason 2. No other library treats a bar chart and a 3D scene as the same object.

| ID    | Item                                               | Pri | Size | Needs |
| ----- | -------------------------------------------------- | --- | ---- | ----- |
| V3-D1 | Animated transitions between 2D, 2.5D and 3D       | P0  | L    |       |
| V3-D2 | three.js objects in data space: a stable contract  | P0  | M    | V2-B8 |
| V3-D3 | Presentation rendering: shadows, ambient occlusion | P1  | M    |       |
| V3-D4 | WebXR: step into a 3D chart                        | P2  | L    | V3-D2 |

### V3-D1 — Animated transitions between 2D, 2.5D and 3D · P0 · L · ✅ Done (2026-12-06)

`layout.view3d` and `depth` exist (`apps/docs/customization/extrusion-2-5d.md`), but moving
between flat and tilted is a relayout, not a story.

- [x] `animate` can transition `view3d` tilt and rotation, `depth`, and a 2D cartesian subplot
      into a 3D `scene` with the same data, with eased camera and geometry. - `depth` is animatable, in px or as a percentage (`0` counts as `'0%'`). - The 2.5D view now animates outside `ordering`, like the 3D cameras, so `depth` rises
      while the plot tilts instead of snapping at the end. - A `scatter` that a transition (`react` or a frame) replaces with a `scatter3d` of the
      same points morphs: - the scene starts looking straight down, framed so the plot shows the 2D ranges, with z
      flattened; - then its camera orbits to its own view, its aspect ratio and ranges move, and z
      rises; - the way back flattens and then swaps the 2D figure in. - Runtime `anim/flat.ts` pairs the traces and moves z. The scene plans its camera, aspect
      and ranges in `scene/morph.ts`, through the new `layoutTweens` context
      (`LayoutTweenContext`, `FlatMorph`). - Tests: `anim/flat.test.ts`, and `scene/morph.test.ts`, which projects the flat view
      and checks the points land on the 2D chart's pixels.
- [x] Hover, selection and the accessible description stay valid during and after a transition.
      They follow the figure drawn: the scene from the first frame in, and the 2D chart once
      the way back ends.
- [x] Reduced motion: transitions jump to the end state. This holds both ways for the morph,
      which is checked in the browser.
- [x] A gallery section, "From flat to deep", with five examples. It is a `flat-to-deep`
      subtype of the 3D family, assigned by the `from-flat-to-deep` tag: - `view3d/flat-to-deep`, `view3d/line-to-helix` and `view3d/heatmap-rise` are new; - `view3d/transition` and `pie/depth-tilt` are tagged.
      The docs section is `extrusion-2-5d.md#from-flat-to-deep`. The gallery manifest still
      needs `pnpm gallery -g …` once Playwright's browsers are installed.

### V3-D2 — three.js objects in data space: a stable contract · P0 · M · 🟡 Partly done (2026-12-13)

`chart.addObject` supplies the data-anchored object API. The direct `ChartThree` escape hatch
remains experimental while V2-B8 is open.

- [x] A stable API to add three.js objects anchored to data coordinates, redrawn on zoom and pan,
      included in picking and export. `chart.addObject(object, { subplot, scale })` returns a
      handle with `invalidate()` and `remove()`, and `chart.objectsAt(x, y)` picks. - Subplots: cartesian (`'xy'`), 3D scenes (`'scene'`), and `'paper'`. 3D scenes publish
      their data transform as the new `Viewport.dataTransform`. - `scale: 'data' | 'pixels'`. - Objects stay the caller's and are never disposed. - Raster and SVG export draw clones. - Placement and picking load as a lazy chunk with the first object. - 6 tests in `packages/runtime/src/pipeline/objects.test.ts`.
- [x] Fixed-size objects on polar and geographic subplots, including the 3D globe. They
      follow the existing coordinate frames with `scale: 'pixels'`, draw over the base layers,
      and return the hit in the subplot's own coordinates. Chromium verified polar rotation
      and fixed size, plus rotation, PNG export and far-side hiding on both globe projections.
      Seven existing object, map and polar visual comparisons passed, and all bundle budgets
      held.
- [x] Per-vertex projection for polar and geographic meshes, lines and points using
      `scale: 'data'`. Nested transforms work in subplot units, and picks identify the
      caller's original object. The chart owns the projected buffers and draws opaque and
      transparent objects over the native subplot. PNG and SVG use the same projected layer.
      Chromium passed 90 object, polar and geographic interaction checks and seven visual
      comparisons. Both placement modules meet the per-file coverage gates.
- [x] Clip data-sized lines at polar plot edges and globe horizons. Indexed lines and loops
      retain their source segment indices and interpolate vertex attributes at the boundary.
      Chromium verified picking and PNG/SVG export at a polar edge and PNG export and rotation
      on both globe projections. A segment with two hidden endpoints is clipped when its
      midpoint projects. All seven targeted visual comparisons passed. The object, polar and
      geographic interaction run passed 92 tests, and its map context-restore case passed on
      rerun. The classic script loads placement and picking with the first object. Chromium
      verified that immediate PNG export waits for the companion, and the packed package includes
      it. The main script measures 709.84 kB gzipped against a 712.5 kB cap.
- [x] Clip mesh faces at polar plot edges and globe horizons when a face has a visible vertex.
      Boundary vertices keep interpolated attributes and shared edges. Picks identify the caller's
      face and preserve its barycentric coordinates. Chromium verified polar PNG/SVG and PNG on
      both globe projections. The changed placement and clipping modules meet the per-file
      coverage gates. All size gates passed, with the classic object companion at 4.53 kB
      gzipped.
- [x] Split data-sized lines at the antimeridian of a world map, including after projection
      rotation. Chromium verified both visible pieces, source picking, and PNG/SVG output.
      An oblique projection case passed in unit tests.
- [x] Split mesh faces at the antimeridian of a world map. The two polygons retain their source
      face for picking and draw separately in PNG and SVG.
- [x] Clip mesh faces that cross both the antimeridian and the viewport edge in one face.
      A map-sized overlay clips the split pieces and keeps picks within the subplot. The
      overlay follows changes to the subplot rectangle.
- [x] Split lines and faces at a cut in Guyou, Gringorten and the Peirce and Gringorten
      quincuncial projections. The cut follows the live rotation. Unit tests cover all four
      projections. Chromium verified separate picks and PNG and SVG export on either side of
      the Guyou and Peirce quincuncial cuts. Scoped verification passed 339 tests and all 36 API
      reports. Pinned Chromium passed 107 interaction and 17 visual cases with one visual skip
      after isolated reruns. Seven packaged browser checks and all 122 size limits passed, with
      the classic object companion at 4.98 kB gzipped.
- [ ] Split an individual line segment or mesh face across multiple cuts. A line prototype
      kept all three pieces in a two-cut Chromium replay, and the classic object companion was
      52 bytes over its 5 kB cap in the size run. The [object guide](../../apps/docs/customization/three-objects.md#limits)
      explains how to subdivide geometry at multiple cuts.
- [x] Document it and write the stub page with three examples: a custom glyph, an annotation
      model, a terrain under a `scatter3d`. The page is `apps/docs/customization/three-objects.md`.
      The examples are `examples/three-objects/{custom-glyph,annotation-model,terrain}.ts`.

**Line and mesh verification (2026-12-13).** All 15 projected-object Chromium checks and the
placement and clipping coverage gates passed. Seven related visual comparisons passed directly.
The `geo/antimeridian` and `geo/holes` screenshots passed on isolated reruns with a 120-second
deadline. Scoped verification passed 3,921 unit tests. The package build, docs lint and all 65
size gates passed. The classic object companion is 4,986 bytes gzipped against its 5,000-byte
cap. Core plus scatter measures 163,742 bytes against its 163,750-byte cap. The optional
coordinate-frame seam hook is in three runtime API reports.

The full Chromium interaction run passed 704 cases and skipped two. All eight initial failures
passed on isolated replay with their original assertions: three airline-globe cases, playback
pause, the ten-cycle shared-geo leak check, Sankey reduced motion, camera orbit, and restoration
of the camera's motion-dependent pixel ratio.

**Viewport clipping (2026-12-13).** Chromium picked the same source face on both sides of the
antimeridian, clipped the face outside the viewport in PNG and SVG, and picked the previously
clipped part after expanding the latitude range. The geographic, polar and projected-object run
passed 118 cases. Five visual comparisons and five packaged object and geographic checks passed.
Scoped verification passed 3,919 unit tests, and all 67 size checks passed. The classic object
companion measures 4,963 bytes with `gzip -n9`
against its 5,000-byte cap, and the main script is byte-identical to the preceding build.
Three regenerated runtime API reports record the optional coordinate-frame clipping argument.
The full Chromium bundle replay passed 100 cases and skipped one native clipboard case.

### V3-D3 — Presentation rendering: shadows, ambient occlusion · P1 · M · 🟡 Mostly done (2026-12-06)

V2-K3 parks shader hooks and post-processing. This takes the narrow part that makes 3D charts
look finished in a slide or a report:

- [x] Opt-in contact shadows and screen-space ambient occlusion for `scene`, `view3d` and
      extruded traces, off by default, as a lazy chunk. - `layout.effects` (`shadows`, `shadowopacity`, `ambientocclusion`, `aointensity`,
      `aoradius`). Render's `PresentationPass` is a `Viewport.pass` in a lazy chunk
      (`loadPresentationEffects`). Image export waits for it. - Scenes get both effects. The 2.5D view gets ambient occlusion only, because a shadow
      cast straight down would hide behind its prisms. - Contact shadows only show on a light floor. On the default dark template they are
      nearly invisible, so the example uses `plotly-classic`.
- [ ] Two presets, `presentation` and `print`, that set lighting, materials and these effects. - Done: lighting and effects. Each preset lights scenes that set no `lighting`. - Not done: materials. Presets leave `material` alone, because a glossy default would
      change how Plotly-model traces read.
- Follow-ups:
  - Done: the IIFE split now sends both effects chunks (`presentation`, `effects`) to the 3D
    add-on, the same way as the other 3D loaders (`scripts/build/iife-split.ts`).
    Checked in a script-tag page.
  - Size budgets raised (2026-12-06), with ledger lines in `tests/bundle/size/policy.ts`:
    animation 8 kB, full 548 kB with C9 at 531.56 kB, 2D IIFE 712.5 kB, 3D add-on 121 kB.
  - The gallery thumbnail for `scene/presentation` is not generated (needs Playwright's
    Chromium).

### V3-D4 — WebXR: step into a 3D chart · P2 · L

A spike: a 3D scene viewed in a WebXR headset with controller hover. Start only if someone asks
or if V3-D2 makes it a small step.

---

## Track C: a catalogue beyond Plotly

| ID    | Item                                                         | Pri | Size | Needs |
| ----- | ------------------------------------------------------------ | --- | ---- | ----- |
| V3-C1 | "Beyond Plotly" family page for the types only Holochart has | P1  | S    |       |
| V3-C2 | GPU-native chart types                                       | P1  | L    | V3-S1 |
| V3-C3 | Write a GPU trace in an afternoon                            | P1  | M    | V2-B8 |

### V3-C1 — "Beyond Plotly" family page · P1 · S

`bar3d`, `chord`, `graph`, `graph3d` and `decisiontree` are scattered across chart families. Put
them on one page in the gallery and the docs, each with a sentence on why Plotly users ask for it.

✅ Done (2026-12-06). `apps/docs/.vitepress/theme/beyond-plotly.ts` holds the five types, each with
why Plotly users ask for it and what they do in Plotly today. `BeyondPlotly.vue` renders them at
`/gallery/beyond-plotly/` (four cards a type) and `/charts/beyond-plotly/` (two), linked from the
gallery front page, the charts index and sidebar, and the generated Plotly compatibility page
(regenerated: it had been missing `decisiontree`). Decision trees got their first four gallery
thumbnails. `tests/docs/beyond-plotly.test.ts` checks the list against the compatibility page's
list of trace types plotly.js does not have, and that each has a guide and thumbnails.

**Alias correction (2026-12-13).** The Plotly 4.1.1 compatibility page had started listing
`scattermapbox`, `choroplethmapbox` and `densitymapbox` as Holochart-only chart types.
The generator now resolves those legacy names to their canonical tile-map traces. The
compatibility page and the Beyond Plotly gallery agree on the eight canonical chart types.
All 13 catalogue tests passed, including comparisons against schemas that still list each
legacy alias. Regeneration, docs lint and scoped verification passed. The full Node 22
coverage run passed with 9,880 unit tests, one expected failure and two skips.

### V3-C2 — GPU-native chart types · P1 · L

Types that are slow or impossible in SVG and are commonly asked for. Each goes in an opt-in
package or lazy chunk (v2 decision 2).

- [x] Hexbin and 2D kernel density at millions of points (shares V3-S1's aggregation).
      Hexbin done (2026-12-06): scatter `marker.aggregate: 'hexbin'` with `marker.aggregatesize`
      (hexagon radius, CSS px). It lives in the lazy density chunk: the bin pass writes each point
      into its hexagon's texel of a grid-sized texture, the colour pass looks up each pixel's
      hexagon and leaves a one-pixel gap. Hexagons keep their screen size and re-bin on zoom and
      pan. Example `scatter/hexbin` (1M points), checked in the sandbox; unit tests in
      `density.test.ts`; performance guide section; changeset `scatter-hexbin.md`. 2D KDE done
      too: `marker.aggregate: 'kde'`, the per-pixel counts blurred by a separable Gaussian of
      `aggregatesize` px (two passes, at most 96 taps a side) and coloured linearly. Example
      `scatter/kde`.
- [x] Ridgeline and horizon charts for many series.
      Done (2026-12-06): `ridgeline` and `horizon` trace types in traces-stats, opt-in through
      `@mk7s/holochart/distributions` (`tracesDistributions`, not in the default statistical set;
      `tests/bundle/esm-no-distributions.spec.ts` checks the main entry leaves them out). Ridgeline
      rows above 4,000 samples use a binned KDE; horizon draws one fill per (sign, band), so the
      draw count does not grow with the number of series. Guides
      `charts/statistical/{ridgeline,horizon}.md`, five examples each, changeset
      `distribution-traces.md`.
- [x] Beeswarm (V2-E19) with GPU collision.
      Done (2026-12-06), but **not on the GPU**: `beeswarm` in the same opt-in entry places markers
      on the CPU, exactly (merged blocked intervals) for rows up to 5,000 markers and in hexagonal
      slots above that, clamped to the row's band (1M markers in about 0.7 s). Placement is cached
      per calc and redone only when the x scale, row height, size or side changes. A GPU pass is
      still open if a real dataset needs more. Guide `charts/statistical/beeswarm.md`.
- [x] Flow maps on the globe: animated arcs and particle flows.
      Done (2026-12-06): `scattergeo` `line.flow` (count, speed, size, trail, color, opacity,
      time) on globe projections, in traces-geo's existing globe chunk. Particle positions are
      computed on the CPU along the great-circle arcs and drawn as one instanced Markers3D draw
      (8,000 dots about 0.3 ms a frame); the clock runs only on screen and stops under reduced
      motion. Example `scattergeo/globe-flows`, maps guide section, changeset `globe-flows.md`.
- [x] Space-time cube: a map extruded along time in a 3D scene.
      Done (2026-12-06) as an example from existing traces, no new type: `scene/space-time-cube`
      (mesh3d land and river at z 0, street lines, ground shadows, depots, six courier paths
      rising through time).

✅ Done (2026-12-06), with two items on the CPU rather than the GPU (beeswarm placement and flow
particle positions); both are noted above.

### V3-C3 — Write a GPU trace in an afternoon · P1 · M

Evidence: `apps/docs/extending/custom-trace.md` and `trace-module-contract.md` are stubs.

- [x] `pnpm create holochart-trace`: a scaffold with schema, calc, a GPU primitive, hover, a
      description for accessibility, a test and a gallery example.
- [x] Write both stub pages against the frozen contract (V2-B8).

✅ Done (2026-12-06), with two differences from the plan. The generator is
`tools/create-holochart-trace` (`@mk7s/create-holochart-trace`, private until a release decides
its npm name: once published, `pnpm create @mk7s/holochart-trace <type>`; in the repository,
`pnpm create:trace <type>`). It writes a lollipop chart as a package: `schema.ts`, `calc.ts`,
`view.ts` (a `LinePrimitive` for the stems, a `MarkerSet` for the heads), `hover.ts` (hover and
box/lasso), `describe.ts`, unit tests, a dev page and a gallery example in `examples/` shape. It
refuses Holochart's and plotly.js's trace type names. `tests/tools/create-holochart-trace.test.ts`
generates a package, typechecks it against the workspace sources and runs its tests inside the
repo suite, so a contract change that breaks the scaffold fails CI. Checked in the sandbox: the
generated chart draws, hovers, and describes itself. The pages are written against the current
contract, which is still `@experimental`: V2-B8 has not frozen it, and both pages say so.
`custom-trace.md` is now a tutorial over the generated files; `trace-module-contract.md` gained
when each hook runs, `TraceView`, the render context, what each category does, and registration.

---

## Track Y: accessibility you can certify

Reason 3. Built; now prove it and take it further.

| ID    | Item                                                           | Pri | Size |
| ----- | -------------------------------------------------------------- | --- | ---- |
| V3-Y1 | Audited by screen-reader users; a published conformance report | P0  | M    |
| V3-Y2 | Sonification: hear a chart                                     | P1  | M    |
| V3-Y3 | Descriptions travel with the chart                             | P1  | S    |

### V3-Y1 — Audited, with a published conformance report · P0 · M

- [ ] Test with NVDA and JAWS on Windows, VoiceOver on macOS and iOS, and TalkBack, against every
      chart family. Pay screen-reader users to do part of it.
- [ ] Publish an Accessibility Conformance Report (VPAT format) for WCAG 2.2 AA.
- [ ] Fix what they find; add their scenarios to `tests/interaction`.

**Browser accessibility coverage (2026-12-12).** [V2-F5](backlogv2.md#track-f-interaction-theming-and-accessibility)
records expanded axe coverage and keyboard tests for chart controls and traces. This story still
needs screen-reader participants and sessions on the named platforms before the conformance report.
The keyboard fixtures now cover the remaining scatter plot matrix and virtualized table traces,
plus streamtube, isosurface and volume in the 3D add-on.

### V3-Y2 — Sonification: hear a chart · P1 · M

- [ ] Play a series as pitch over time from the keyboard, with the summary's trend read first.
      Lazy chunk; off unless the user asks for it.

### V3-Y3 — Descriptions travel with the chart · P1 · S · ✅ Verified locally (2026-12-13)

- [x] Exported PNG/JPEG/WebP carry the summary as alt text in metadata; SVG export (V2-D1) carries
      `<title>` and `<desc>`.
- [x] `HolochartWidget` in Python exposes `describe()` (shares V3-AG8).

**Notebook verification (2026-12-13):** The widget requests the accessible description and
structured insights from the live chart. The result includes in-place edits, the visible axis
ranges, and selections. Packaged Chromium, Firefox and WebKit each verified a single response
when two views were open. Python 3.10, 3.12 and 3.14 each passed 55 installed-wheel tests with
five opt-in skips. Coverage was 62.54%, 64.04% and 64.00%, respectively.

JupyterLab 4.6.4 with Python 3.14 returned the live description while the cell awaited it.
The Python 3.10 kernel protocol check passed with the request and result in separate cells.
The older JupyterLab browser attempt hit an IPykernel 7.3 subshell error before the description
request. Scoped verification, Ruff, mypy and the Chromium bundle suite passed, with 121 browser
passes and one opt-in clipboard skip.

---

## Track P: Python and notebooks

Reason 4 for the largest group of Plotly users. Most of the engineering is V2-H1–H4; this track
adds the reasons to switch.

| ID    | Item                                                 | Pri | Size | Needs        |
| ----- | ---------------------------------------------------- | --- | ---- | ------------ |
| V3-P1 | One line to switch plotly.py to Holochart, from PyPI | P0  | S    | V2-H1        |
| V3-P2 | Streamlit, Dash, marimo and Panel components         | P1  | L    | V2-H2        |
| V3-P3 | Show 10M points from pandas or Polars                | P1  | M    | V2-H2, V3-S1 |

### V3-P1 — One line to switch plotly.py to Holochart, from PyPI · P0 · S

- [ ] `pip install holochart-py` then `import holochart; holochart.register_renderer(default=True)`
      works with no repository clone (needs V2-H1). **Ready, not uploaded (2026-12-07):** the
      wheel built from a packed npm tarball installs offline in a fresh venv and passes
      `smoke_installed.py`. Open: the first PyPI upload, which waits on the maintainer's
      trusted-publisher setup (`docs/release/releasing.md` step 8).
- [x] `pio.renderers.default = "holochart"` works as well, for users who never import holochart.
      The wheel's `holochart-py.pth` registers the renderer when `plotly.io` is imported (about
      1.4 ms at startup, anywidget not loaded until a chart is shown); editable installs include
      it; `HOLOCHART_NO_PLOTLY_HOOK=1` turns it off.
- [x] Report Plotly figures that render worse than with plotly.py, from the user's notebook, with
      one call: `holochart.report(fig)`. Lists the engine's validation issues (template ones
      counted separately) and links a prefilled GitHub issue with the figure outline, versions and
      browser.

### V3-P2 — Streamlit, Dash, marimo and Panel components · P1 · L · ✅ Done (2026-12-07)

- [x] `st_holochart(fig)`, a Dash component (not a Dash-style framework, so v2 decision 8 holds),
      a marimo `anywidget` and a Panel pane, each with click and selection events back to Python.
      `holochart.streamlit`, `holochart.dash`, `holochart.panel`, and `mo.ui.anywidget` around
      `HolochartWidget`. Each checked in a browser on 2026-12-07 (click a point, box-select two;
      the click and the indices printed by Python): Streamlit 1.68, Dash 4.5.2, marimo, Panel 1.11.2.
      Found and fixed while checking: Streamlit's placeholder Plotly template (drawn with
      plotly.py's default instead), marimo's JSON-encoded selection indices, Panel's transpiler
      breaking the bundle (`_bundle` loads it as is), Bokeh not taking memoryviews. Not in CI: the
      four frameworks are only checked by hand (`apps/docs/python/apps.md`).

### V3-P3 — Show 10M points from pandas or Polars · P1 · M

- [x] A notebook that plots 10M rows from Polars through Arrow, next to the same notebook with
      plotly.py, both timed. `examples/notebooks/benchmarks/polars-10m-{holochart,plotly}.ipynb`,
      generated from `.py` sources (`build.py --check`), and `run.mjs`, which runs both in a real
      JupyterLab with Chrome's GPU. One run on one desktop (2026-12-07, Chrome 157): display to
      first draw 3.4 s for Holochart against 31.1 s for plotly.py 7.2.0 `Scattergl` (the notebook
      renderer, timed from a `post_script` stamp). Not published: the page
      (`apps/docs/python/large-data.md`) quotes no numbers until runs come from an idle machine.
- [ ] Publish it with V3-W1.

---

## Part II — Agent-ready Holochart

Two audiences. **Agents that make charts** for a user (in a chat, a notebook, an IDE, a data app)
need to know what a valid figure looks like, check what they wrote, and see what it draws.
**Coding agents that work on this repository** need to know where things are, what is current,
and how to check their own work. Track AG is the first; track AR the second.

The loop an agent should be able to run without a person:

```
request ──▶ write figure ──▶ validate ──▶ render ──▶ look / describe ──▶ done
                 ▲               │            │              │
                 └───── fix ◀────┴────────────┴──────────────┘
```

Today only "validate" exists outside a browser, and only for code that sets up a registry.

## Track AG: agents that make charts

| ID      | Item                                                          | Pri | Size | Needs          |
| ------- | ------------------------------------------------------------- | --- | ---- | -------------- |
| V3-AG1  | `llms.txt`, `llms-full.txt` and Markdown for every docs page  | P0  | S    |                |
| V3-AG2  | JSON Schema for figures, split so it fits in a context window | P0  | M    |                |
| V3-AG3  | `holochart` CLI: validate, render, describe                   | P0  | L    | V2-D3          |
| V3-AG4  | `@mk7s/holochart-mcp`: an MCP server                          | P0  | L    | V3-AG2, V3-AG3 |
| V3-AG5  | Errors an agent can fix from: codes, fixes and docs links     | P0  | M    |                |
| V3-AG6  | Compact figures: fewer tokens for the same chart              | P1  | M    |                |
| V3-AG7  | The gallery as a searchable example corpus                    | P1  | M    |                |
| V3-AG8  | Structured insight: what the chart shows, as data             | P1  | M    |                |
| V3-AG9  | An eval: how often does an agent get the chart right?         | P0  | L    | V3-AG3         |
| V3-AG10 | Agent skills and editor rules, generated from the docs        | P1  | S    | V3-AG1         |
| V3-AG11 | Interactive charts inside chat clients (MCP Apps)             | P1  | M    | V3-AG4         |
| V3-AG12 | Figures from a model are untrusted input                      | P0  | M    |                |

### V3-AG1 — `llms.txt`, `llms-full.txt` and Markdown for every docs page · P0 · S

Was V2-I5's second checkbox (P1). Promoted: it is the cheapest thing on this list and the first
thing an agent with web access looks for.

- [x] `mk7s.dev/holochart/llms.txt`: a curated index (what Holochart is, install, the figure
      model, one example per chart family, the Plotly differences, links to everything below).
- [x] `llms-full.txt`: the guides and the fundamentals concatenated as Markdown, under 100k tokens.
      The attribute reference is linked, not inlined (see V3-AG2).
- [x] Every docs page also served as `.md` at the same path, with live `<Example>` components
      replaced by their figure JSON.
- [x] A test fails the docs build when `llms-full.txt` grows past its budget.

Done (`apps/docs/.vitepress/llms.ts`, `scripts/gen-llms.ts`, `tests/docs/llms.test.ts`). An
`<Example>` becomes its TypeScript source, not figure JSON: most examples build their figure in
code. Heading anchors (`{#code}`) are stripped. `llms-full.txt` is about 98k tokens, with pages
that do not fit listed at the end.

### V3-AG2 — JSON Schema for figures, split so it fits in a context window · P0 · M

Evidence: `apps/docs/public/plot-schema.json` is 2.2 MB in Plotly's dialect (`valType`,
`editType`, `role`). Model providers' structured-output and tool APIs take JSON Schema.

- [x] Generate JSON Schema (draft 2020-12) from the attribute DSL in `tools/schema-gen`: one file
      per trace type, one for layout, one for config, and a root `figure.schema.json` that
      references them. Keep `description`, `enum`, `minimum`/`maximum` and defaults.
- [x] A "core" profile per trace type with the attributes that appear in the gallery and the
      corpus (V2-E1), small enough to pass as a tool input schema (target: under 8k tokens for
      `scatter`). The full profile stays available.
- [x] Publish at stable URLs (`/schema/v1/scatter.json`) and in the npm package.
- [x] A test checks that every gallery figure validates against the JSON Schema and that the
      schema rejects what `validate()` rejects as an error.

Done. The generator is `packages/export/src/json-schema.ts` (with `tools/schema-gen` CLIs
`json-schema` and `core-profile`); the core profile is drawn from 889 gallery figures, and core
`scatter` is about 6.9k tokens. Published by `gen:schema` at `<base>schema/v1/` and in
`@mk7s/holochart-export` (`figureSchema`, `figureSchemas`). `json-schema.test.ts` validates the
gallery with Ajv.

**Gallery verification (2026-12-13).** The election box and violin figures each use their
trace's own point-display attribute. Fresh captures passed strict JSON Schema validation and
both visual comparisons passed without updated baselines. A local corpus covering all 891
published examples contained 896 charts. Ajv accepted all 895 checked charts. The custom-symbol
example still needs marker registrations outside its figure JSON, so the static schema check
excludes that one chart.

### V3-AG3 — `holochart` CLI: validate, render, describe · P0 · L

An agent in a terminal, a CI job or a server can check and see a chart without writing browser
code. Needs V2-D3 (headless rendering), promoted to P0 here.

- [x] `npx @mk7s/holochart-cli validate fig.json`: every issue as JSON (`--format json`) or text;
      exit code 1 on errors. Registers every trace package, geo and graph included.
- [x] `holochart render fig.json -o out.png --width 1200 --scale 2`: headless Chromium through
      Playwright (decision 4). Also `--format svg` once V2-D1 lands.
- [x] `holochart describe fig.json`: the accessible name, summary and data tables as Markdown or
      JSON, without a browser where the trace's description does not need layout.
- [x] `holochart convert plotly.json`: a Plotly figure in, a Holochart figure and a loss report
      out (V2-E2's loss-aware import).
- [x] Each command also importable from Node: `import { validateFigure, renderFigure } from
'@mk7s/holochart-cli'`.

Done, in `@mk7s/holochart-export` (bin `holochart`) rather than a new `-cli` package: it
already owned headless rendering. Commands `validate` (`--fix`, `--strict`, `--no-suspicious`),
`render`/`export`, `describe`, `convert` and `schema`; figures are untrusted unless `--trusted`.
Node API: `validateFigure`, `repairFigure`, `describeFigure`, `convertPlotlyFigure`,
`createRenderer`. `describeFigure` can describe figures containing only tile-map traces in Node
when their data and any GeoJSON are inline. Geo traces render and describe headlessly since the
geo add-on script (2026-12-08).

**2026-12-13.** CLI and Node rendering and descriptions also support `graph`, `graph3d`,
`chord`, `decisiontree`, `ridgeline`, `horizon` and `beeswarm`. The exporter loads a private
companion for those figures and serves both graph workers from its isolated page origin.
Chromium verified PNGs and descriptions for all seven types and loaded both worker scripts from
that origin. The companion measured 128.85 kB gzipped against its 135 kB budget. The packed CLI
also passed the headless graph check. Verification passed 71 unit tests, and the Chromium
bundle suite passed 85 tests with one native clipboard case skipped.

**Tile maps (2026-12-13).** The Node exporter and CLI render and describe `scattermap`,
`choroplethmap` and `densitymap` with the default network-free basemap. The exporter loads
MapLibre and its worker from its isolated origin only for figures with tile-map traces.
Chromium verified all three trace types in PNG, the basemap layer order in SVG, and that an
external tile server received no requests. The packed CLI rendered a 360 × 240 PNG and an SVG
and returned the trace description with both display variables unset. A single offline
PowerPoint deck also rendered a graph and a tile map.

Verification passed 72 unit tests, all 16 packed-package tests, and every size budget. The
Chromium bundle suite passed 85 tests, skipped one native clipboard case, and reported a PNG
mismatch in the classic Plotly aliases test. That test passed when rerun on the same build.

**Tile-map data tables (2026-12-13).** The chart description provides scatter coordinates and
labels, choropleth values by location, and density coordinates and weights. Summaries count
positioned points, matched regions, and contributing samples. The preview keeps up to 100 rows and
reports the total. Chromium verified the tables through the headless API and CLI, and the map
keyboard and accessibility checks passed. All nine tile-map evaluation runs passed. The
description chunk measures 1.06 kB gzipped. Scoped verification passed 71 unit tests after
generating the MCP docs index, and the Chromium bundle suite passed 88 tests with one native
clipboard case skipped.

**Browser-free tile-map descriptions (2026-12-13).** The one-shot Node API and `holochart
describe` run the same defaults, calculations and description code in Node for tile-map figures
with inline data and GeoJSON. A mixed tile-map fixture matched Chromium's JSON, including
selection, hidden traces, and tables. The installed CLI described a density map with an empty
browser install path and both display variables unset. Mixed chart families and figures that
need layout still go through Chromium. The data description entry has a separate build, which
keeps core plus scatter at 163,749 bytes gzipped against its 163,750-byte limit. Scoped
verification passed 71 unit tests and all 12 focused Chromium headless checks passed, including
the classic companion for graph figures. The final bundle regression run passed 87 cases,
skipped the native clipboard case, and timed out in two cases. The classic Plotly alias case
passed on its own. Splitting the other case into Chromium parity, browser-free CLI, and layout
fallback checks passed all three. All size gates held, including the 128.85 kB classic graph
companion. The full visual run passed 966 examples and skipped 105. Both geographic screenshot
timeouts passed on rerun, with a 120-second deadline for `geo/holes`. `decisiontree/light` produced
the same 17,275-pixel difference and the same image as the earlier pre-density comparison.

**Browser-free domain descriptions (2026-12-13).** Pie, funnel-area, indicator and table figures
can also use the Node API and CLI without Chromium. A mixed report matched Chromium's JSON,
including hidden stages, the indicator delta and the first 100 rows of a 105-row table. The
installed CLI described a table and density map together with an empty browser install path
and both display variables unset.
Treemap, sunburst, icicle and Sankey also run in Node. Chromium and Node returned identical JSON
for the four traces together, including labels and tables. The installed CLI also described
Sankey, a table and a density map within one figure without Chromium. Scoped verification
passed 71 unit tests. The full Chromium bundle suite passed 94 cases and skipped the native
clipboard case. Figures that need computed axes or a rendered view still use Chromium.
The lazy Node adapter measures 374 bytes gzipped, and all size gates passed.

**Parallel trace descriptions (2026-12-13).** Parallel coordinates and parallel categories
also run in Node. A mixed fixture matched Chromium's JSON, including the brush selection
column, reversed coordinate range, category display order, and weighted path counts. Both
focused browser checks passed, including the fallback for figures that need layout. Scoped
verification passed 267 tests against the integration base.

**Optional domain trace descriptions (2026-12-13).** Chord diagrams and decision trees can
also be described in Node. A mixed fixture with hidden chord links and decision-tree statuses
returned identical JSON from Chromium and Node. The CLI described both with an empty browser
install path and both display variables unset. Scoped verification, including 59 unit tests,
all four focused browser cases, and all 65 size gates passed. The lazy Node adapter is 375
bytes gzipped.

### V3-AG4 — `@mk7s/holochart-mcp`: an MCP server · P0 · L

Puts the loop above inside any MCP client (Claude, IDEs, agent frameworks).

- [x] Tools: `list_chart_types`, `get_schema(traceType, profile)`, `validate_figure`,
      `render_figure` (returns a PNG image), `describe_figure`, `search_examples(query)`,
      `convert_plotly_figure`.
- [x] Resources: the `llms.txt` index, the docs pages as Markdown, the gallery figures.
- [x] A prompt template, "make a chart from this data", that walks the validate–render–describe
      loop.
- [x] stdio and streamable HTTP transports; runs with `npx` and no other setup.
- [ ] Listed in the public MCP registries; a docs page on installing it in common clients.

Done except the registry listings, which are for the maintainer at release: `packages/mcp`
(`@mk7s/holochart-mcp`, bin `holochart-mcp`), stdio by default and `--http` (localhost, DNS
rebinding protection). Docs page `apps/docs/guides/ai-agents.md` covers Claude Code, Claude
Desktop, Cursor and VS Code. `holochart://docs/{path}` fetches pages from the published site
(`--offline` turns that off). Another session later added a `share_chart` tool (backlogv4).

### V3-AG5 — Errors an agent can fix from · P0 · M

`Issue` has `path`, `expected` and `suggestion` (`packages/core/src/validate/issues.ts`). An
agent still has to guess how to apply a suggestion, and warnings go to the console by default.

- [x] Every issue carries a `fix`: a JSON Patch an agent can apply, where one exists (rename the
      key, clamp the value, replace the enum value with the nearest one).
- [x] Every `IssueCode` has a docs anchor in `apps/docs/reference/errors.md`, and the issue
      carries its URL.
- [x] `repairFigure(figure)` applies the safe fixes and returns the figure and what it changed.
- [x] Issues for figures that are valid but probably wrong: a log axis with zero or negative data,
      a category axis with numeric strings, a pie with negative values, all data off-range, a
      trace with no visible points. Code `suspicious`, severity `warning`.
- [x] Runtime errors after validation (calc, render) carry the same shape, so one handler covers
      both.

Done. `Issue.fix` is `{ patch, description, safe }` (RFC 6902 on `{ data, layout, config }`),
`Issue.url` points at `reference/errors#<code>`, `repairFigure` is in `@mk7s/holochart-core`
(`@mk7s/holochart` does not re-export it yet). `validate(…, { suspicious: true })` adds the
`suspicious` checks, plus `opacity: 0` and all-empty data. Calc and render failures throw
`ChartError` with codes `calc-failed` and `render-failed`.

### V3-AG6 — Compact figures: fewer tokens for the same chart · P1 · M

Agents pay per token and lose accuracy with long outputs. `datasets` with `'@column'` references
and `styleRules` already help.

- [ ] Measure tokens per gallery figure, in Plotly form and in the most compact Holochart form.
      Publish the table next to V3-AG9.
- [ ] Datasets that point to data instead of holding it: a URL to CSV, JSON, Arrow or Parquet,
      loaded when the chart mounts, so an agent never writes the data out.
- [x] A JSON form of Express: `{ "express": "scatter", "dataset": "sales", "x": "month",
"color": "region" }` expands to a full figure. Same names as `hx.scatter` options.
- [x] Encourage the compact form in `llms.txt`, the skills and the MCP prompt.

Partly done. The JSON form is `fromSpec` in `@mk7s/holochart-express` (`express.fromSpec` in the
bundle): `express` names any `hx` function, `data` or `dataset` + `datasets` is the table, other
keys are options, `layout` and `config` merge over the result. The export package's
`expandFigure` applies it first, so the CLI and every MCP tool take a spec; a 311-byte spec
renders a two-region line chart. Not done: the token table (it needs a compact form per gallery
figure, best written with V3-AG9's tasks) and URL-backed datasets, which overlap the Arrow and
live-data work under way for backlogv4.

### V3-AG7 — The gallery as a searchable example corpus · P1 · M

- [ ] Every gallery example exported as `{ id, title, description, tags, figure (JSON), thumbnail,
describe() output }`. Examples that use JavaScript style functions also get a `styleRules`
      version, or are marked not serializable (ADR-012).
- [x] Served as a JSON file with the docs and through `search_examples` in V3-AG4.
- [ ] Used as the few-shot pool in V3-AG9.

Partly done: `packages/mcp/scripts/gen-data.ts` indexes 877 examples (592 with a figure under
8 KB) for `search_examples` by keyword. No thumbnails or `describe()` output yet, and the index
ships in the MCP package rather than with the docs.

### V3-AG8 — Structured insight: what the chart shows, as data · P1 · M

`describe()` returns sentences built from `TraceInsight` facts (`packages/runtime/src/a11y/summary.ts`).
An agent reading a user's dashboard wants the facts.

- [x] `chart.insights()` returns the trend, extremes, shares, distributions and correlations as
      typed data, with units and formatted values.
- [x] The current view in the same form: visible ranges, selected points, hidden traces, the
      hovered point. An agent asked "what am I looking at?" can answer.
- [x] Exposed from the CLI, the MCP server and the Python widget.

Done. `runtime/src/a11y/insights.ts` (`traceFacts`, loaded with the
summary code and using its rules) turns each insight kind into JSON: every value with the text
the chart shows. The view comes from the axes, `selectionOf` and the emitter's last `hover`
(recorded as it is sent, so charts without hover listeners pay nothing). `holochart describe
--format json` and MCP `describe_figure` (JSON) include `insights`. Units are the axis formatting,
not a separate field. The Python widget returns the same `insights` structure for the current
notebook view through `describe()` (V3-Y3).

### V3-AG9 — An eval: how often does an agent get the chart right? · P0 · L · 🟡 Partly done (2026-12-13)

- [x] 211 tasks in `tools/agent-eval/`: a request in plain language and a dataset, with checks
      (validates, the trace type is right, the right columns are mapped, the summary mentions the
      expected trend, renders without errors). The tasks span 15 families and include scale, 2D and
      3D, accessibility, Plotly compatibility, and agent-facing figure options.
- [x] Add graph and optional distribution cases now that the headless exporter renders them.
- [x] Add tile-map cases after their headless paths can render them.
- [x] Add an opt-in Plotly.js comparison for a set of shared tasks.
- [x] Expand the Plotly.js comparison to the 14 chart families shared with Plotly.js.
- [x] Add a D3 code comparison for three shared Cartesian tasks.
- [x] Extend the D3 comparison with geometry checks for more shared tasks.
- [x] Conditions: no docs, `llms.txt` only, MCP server. Report pass rate, tokens and turns.
- [x] Run the offline reference subset nightly and the full reference suite on demand.
- [ ] Publish measured model reports in `docs/agent-eval/` with the model and date.

Harness in place with 211 tasks. Paid Claude runs still need approval.
`tools/agent-eval/`:

- `tasks.ts` and its family fixtures define 211 tasks across 15 families. Each has a request, a table, what a right answer
  contains (trace types, columns mapped to attributes, split by group or not, the expected
  insight: trend, correlation sign, largest part, highest point, price change) and a reference
  answer. Fourteen references are Express specs and two use `datasets` with `@column` references.
  Added polar charts, parallel coordinates and categories, a scatterplot matrix, Sankey flows,
  tables and three 2D↔3D tasks. The latter cover tilted and extruded Cartesian charts and
  authored pie animation frames.
- `checks.ts`: `validateFigure` with no errors, trace types and columns read from the expanded
  figure (`expandFigure`, `@column` references resolved), `describe` draws at least one trace, and
  the expectation met by `insights` (V3-AG8) or, failing that, named in the summary or overview.
  The column grader checks nested mappings on visible traces of the requested type and checks
  that every requested group has a distinct trace with the correct rows. The property grader
  checks specified depths, tilts and frame contents.
- `runner.ts`: the three conditions; the MCP one runs the real server in the same process
  (`mcp-link.ts`, JSON-RPC with no client package). Up to 8 model calls per task; pass rate,
  input and output tokens, turns, tools called and the model that answered are recorded.
- `report.ts`: `docs/agent-eval/<date>-<model>.md` and `.json`, by condition and by family, with
  each failure and its first failed check.
- `claude.ts`: a Claude model through the official SDK (default `claude-opus-5-5`, `--effort`,
  server-side refusal fallbacks on unless `--no-fallbacks`; the system prompt is cached). The SDK
  is loaded only for a real run and is not a dependency yet (`pnpm add -Dw @anthropic-ai/sdk`).
- `cli.ts` (`pnpm agent-eval`): prints the plan and stops without `--yes`; `--self-check` runs
  every reference through every check in headless Chromium with no model. All pass.
- `eval.test.ts`: a fake model through all three conditions (the MCP one validates, then
  answers), wrong answers graded by the check they fail, the insight logic, and the reports.

**Offline verification (2026-12-12).** All 600 reference checks passed in one headless Chromium
run across the three conditions. The 17 harness unit tests and tooling typecheck passed, and
all 200 reference figures validate without warnings.
The field cases check 3D bars, cone vectors, streamtube seeds, isosurfaces, both volume modes,
and independent surface height and color grids. They also grade icicle totals, funnel-area
labels, density contour bins, a parallel-axis brush, and a weighted histogram.
Configuration cases cover density switching, line simplification, worker binning, chart
accessibility settings, and Plotly-compatible axis controls. Cartesian cases add area fills,
error-bar columns, range controls, selection, annotations, and a plot-spanning shape.
Statistical cases cover cumulative and normalized bins, precomputed quartiles, violin spans,
and contour constraints and labeling. The next cases add hierarchy tiling and depth,
Sankey placement and link styles, and table order, widths, and per-row colors. The geographic,
polar and 3D additions grade projections, radial axes, camera settings, and mesh and surface options.
The final additions cover OHLC and candlestick styling, price and volume on separate trace types,
indicators, waterfalls, named data columns, frame updates, and literal style-rule attribute paths.

**Optional trace coverage (2026-12-13).** Added eight references for preset and worker-laid-out
networks, 3D wiring, directed chord diagrams, decision trees, ridgelines, horizon charts and
beeswarms. The full offline run passed all 624 checks across 208 tasks and three conditions.
All references validated without warnings. The 21 harness tests passed, including a negative
check that rejects a rewired graph with the correct node positions.

**Tile-map coverage (2026-12-13).** Added offline port markers, districts joined to inline
GeoJSON, and weighted port density with a fixed radius. The 24 harness tests passed and reject
wrong marker positions, a wrong feature join, and replaced density weights. All 211 references
validated without warnings and passed all 633 conditions in headless Chromium. The pinned
Playwright container passed all 39 checks in the expanded 13-task nightly subset with networking
disabled.

**Reference workflow (2026-12-12).** GitHub Actions is configured to run a nightly subset and the
full suite on manual dispatch, with Markdown and JSON artifacts. All 36 checks in the initial
12-task subset passed in the pinned Playwright container with networking disabled. The hosted
run is pending.

**Plotly.js comparison (2026-12-12).** `--conditions none,plotly` selects 146 shared tasks across
all 14 chart families. Both conditions grade the same trace types, column mappings and requested
settings. The Plotly condition validates with pinned strict Plotly.js 4.1.1 and exports a PNG in
Chromium using a locally served, checksum-pinned world basemap for geographic charts. All 292
paired reference checks and 19 harness unit tests passed. A weighted histogram with altered
values still rendered and failed the shared column check.

**D3 comparison (2026-12-12).** `--conditions none,plotly,d3` compares two line charts and one
horizontal bar chart. The D3 grader checks sampled SVG geometry, stroke styling and category
order in a non-root Chromium sandbox inside a network-disabled Docker container. All nine
paired reference checks passed. A step in the wrong direction, a thin dash, and misassigned
bars each failed the relevant check. A browser request to an external origin was blocked,
and a script with an infinite loop timed out.

**D3 comparison expansion (2026-12-13).** The shared suite now also grades vertical bars with
a horizontal legend and scatter points with symmetric vertical error bars. All 15 reference
checks passed across the Holochart, Plotly.js and D3 conditions. The D3 grader rejected four
rendered variants with misassigned bar heights, a stacked legend, shifted scatter points, or
asymmetric error spans. Tile-map fixtures need a headless bundle path. Publishing a model report
still requires an approved paid run.

Found while building it:

- **The headless renderer drew no maps.** The export package's page (and so the CLI and the
  MCP server's `render_figure` and `describe_figure`) loaded the main and 3D bundles only:
  `render` rejected a geo trace, and `describe` reported "Empty chart." instead of failing.
  Fixed 2026-12-08: the geo add-on script (`holochart-geo.iife.min.js`, V2-G4) now exists and the
  page loads it; `describe` rejects a trace type it has no module for, as `render` does. The four
  map tasks lost their `knownGap` and pass.
- **Funnels report no insight facts** (`describeBarLike` gives none), so the funnel task checks
  no insight.
- Scatter clouds whose points come sorted by `x` report a trend, not a correlation; the check
  accepts either.

Acceptance: a published result, and every Track AG item states the eval change it caused.

### V3-AG10 — Agent skills and editor rules, generated from the docs · P1 · S

- [x] A Claude Code skill (`SKILL.md` with the figure model, the validate–render loop, common
      recipes and the top mistakes from V3-AG9), packaged as a plugin.
- [x] The same content as Cursor rules, GitHub Copilot instructions and an `AGENTS.md` snippet
      users can paste into their own projects.
- [ ] Generated from the docs and the eval's failure list, so it does not drift.

Done except the eval's failure list (no V3-AG9 yet; "Common mistakes" is hand-written in
`apps/docs/.vitepress/agent-skill.md` until then). `agent-rules.ts` fills that template with the
llms index's key facts and the errors page's issue codes; the docs build serves the four files at
`<base>agents/`. The plugin is `plugins/holochart/` (skill and MCP server) with
`.claude-plugin/marketplace.json`; `tests/docs/agent-rules.test.ts` keeps the committed skill in
step and validates its JSON recipes.

### V3-AG11 — Interactive charts inside chat clients · P1 · M

- [x] An MCP App (`ui://` resource) from V3-AG4 that renders the figure as a live, interactive
      Holochart inside clients that support MCP Apps, with the PNG as the fallback.
- [x] The script-tag build loads under the client's content security policy (see
      `apps/docs/guides/csp.md`).

Done (MCP Apps spec 2026-01-26), checked in Chromium with a stand-in host, not yet in a real
client. `render_figure` carries `_meta.ui.resourceUri: 'ui://holochart/chart.html'`. The view
inlines the script-tag build (about 2.6 MB), so it needs no script domain; it follows the CSP
guide's setup without blob URLs (`useWorker: false`, default font from jsDelivr, the one origin in
`_meta.ui.csp`). It draws the tool input, or for an Express spec the figure in the result's
`structuredContent`, with `config.untrusted: true`.

### V3-AG12 — Figures from a model are untrusted input · P0 · M

A figure written by a model, or by a page a model read, must not be able to harm the user.
`richtext.ts` already limits links to `http:`, `https:`, `mailto:` and relative URLs.

- [x] Audit every place a figure string reaches the DOM or a URL: rich text, hover templates,
      `layout.images` sources, geo and font assets, `datasets` URLs (V3-AG6), the modebar.
- [x] `config.untrusted: true`: no network requests outside an allowlist, no links, limits on
      array lengths, string lengths, trace count and nesting, so a hallucinated 10⁹-element array
      fails fast instead of freezing the tab.
- [x] The CLI and MCP server turn it on by default. Document it in `SECURITY.md` and the CSP guide.
- [x] Fuzz the validator and the pipeline with generated figures (`fast-check` is already a dev
      dependency; extend `property-nightly.yml`).

Done. The audit is the table in `SECURITY.md`. `config.untrusted` and `config.allowedOrigins`
(`guardUntrusted` in core, applied by the runtime): limits of 1,000 traces, 10M-element arrays,
100k-character strings, nesting 32 and 50M values; `<a>` links stripped; figure images, custom
map data and 3D textures outside the allowlist dropped; custom modebar buttons dropped
(their icon is set with `innerHTML`). Code `blocked-content`, or `limit-exceeded` as a
`ValidationError`. Fuzzing: `core/src/__testing__/agent-properties.test.ts` (picked up by the
nightly property workflow) and a pipeline property in `runtime/src/chart.untrusted.test.ts`.
Font assets are not fetched from figure strings; `datasets` URLs wait for V3-AG6.

**Texture audit (2026-12-13).** The origin guard now covers environment textures in all numbered
scenes and matcaps in trace and line materials, including inline templates and animation frames.
It retains the built-in `studio` and `city` lighting and permitted textures. Scoped verification
passed 5,897 unit tests. The packaged network-denial checks passed in Chromium, Firefox and WebKit.
The full Chromium bundle suite passed 118 tests with one opt-in clipboard skip, and four existing
material examples passed visual comparison. All 129 size gates and 37 API reports passed, with
the main classic script at 710,794 bytes gzipped against its 712,500-byte budget.

---

## Track AR: coding agents that work on Holochart

The repository should let a coding agent find the current plan, run the right check for what it
changed, and know when it is done.

| ID     | Item                                                             | Pri | Size |
| ------ | ---------------------------------------------------------------- | --- | ---- |
| V3-AR1 | `AGENTS.md` at the root and in each package                      | P0  | S    |
| V3-AR2 | One planning index; retire stale documents                       | P0  | S    |
| V3-AR3 | Checks scoped to what changed, with failures that say what to do | P1  | M    |
| V3-AR4 | Clean working state between agent runs                           | P1  | S    |

### V3-AR1 — `AGENTS.md` at the root and in each package · P0 · S

- [x] Root `AGENTS.md` (and a `CLAUDE.md` that points to it): the package map, Node and pnpm
      versions, which commands to run for which change, generated files never to edit by hand
      (`packages/*/src/generated`, `api-reports/`, `docs/perf/gpu-benchmarks.md`, gallery
      thumbnails), when a changeset is needed, the bundle budget, and the visual-baseline
      workflow on Linux. **Done (2026-12-07):** also lists the other generated outputs (fonts,
      basemaps, docs reference) with the command that writes each.
- [x] One short `AGENTS.md` per package: what it owns, its tests, its public-API rules. **Done:**
      the 18 packages present in the initial pass, including `holochart-py`. The architecture
      tests that guard a package are named in its file. **Follow-up (2026-12-13):** added guides
      for MCP and the tile-map traces and verified coverage of all 20 package directories.
- [x] Taken from `CONTRIBUTING.md` and `ARCHITECTURE.md`, not a second copy: link where possible.
      Both now link `AGENTS.md`.

### V3-AR2 — One planning index; retire stale documents · P0 · S

- [x] `docs/planning/README.md` lists every planning document, what it covers, whether it is
      current, and which one wins in a conflict.
- [x] Move `plan.md`, `research.md`, `backlog.md` and `backlog-site.md` to `docs/planning/archive/`
      once their open items are mapped (v2's ID map already covers most). Keep `backlogv2.md` and
      this file at the root, or move all of them together. **Done (2026-12-07):** the backlogs
      stay at the root. The first pass matched 97 of 287 rows by ID. BW-45 reviewed the other
      190 entries and recorded 25 complete, 30 obsolete and 135 carried forward.
      **Recheck (2026-12-13):** all 287 historical open checkboxes outside code examples match
      rows in the [carryover ledger](carried-over.md). The active backlogs track
      implementation and acceptance.
- [x] Mark archived documents with a first line saying so, so a search hit cannot be mistaken for
      the current plan.

### V3-AR3 — Checks scoped to what changed · P1 · M

- [x] `pnpm verify` runs typecheck, lint and the unit tests for the packages a diff touches, and
      prints the browser suites it would also need, with their commands. **Done (2026-12-07):**
      `scripts/verify.ts` (`--base`, `--dry-run`); Prettier and ESLint on the changed files,
      typecheck of the touched packages and their dependents, `vitest run --changed`. Also
      reminds about changesets, generated files and Linux baselines. The rules are in
      `scripts/verify-plan.ts`, tested in `tests/tools/verify-plan.test.ts`.
- [x] Failures in the bundle budget, the API report and visual baselines print the exact command
      that updates or explains them. **Done:** `pnpm size` runs size-limit through
      `tests/bundle/size/check.ts`, which prints the steps on failure; a visual diff names its
      diff image and the update command; the API report already printed `pnpm api:report` and
      now also names the export lists.
- [x] A list of known-flaky tests in one file, read by the test runners, so an agent does not
      chase them. **Done:** `tests/known-flaky.ts`. Vitest retries a listed test twice and prints
      its reason and check when it still fails; a Playwright reporter in the four suites marks
      listed failures. It starts with the two `packages/holochart` cold-import timeouts.

### V3-AR4 — Clean working state between agent runs · P1 · S

Evidence: eight stale worktrees in `.claude/worktrees/`; this branch carries ~670 uncommitted
files.

- [x] Commit or split the current working tree before v3 work starts (it mixes V2-B2, C2, C5, C6
      and C8 work and new demos). **Done:** committed as `41a9908` (PR #57). The main checkout
      has new uncommitted work since, from another session.
- [ ] Remove the stale worktrees and document the multi-agent wave workflow in `AGENTS.md`,
      including cleanup. **Mostly done (2026-12-07):** the eight folders were copies from another
      machine (their gitdirs pointed to `/Users/…`). The seven that matched their branch's commit
      exactly are removed and `git worktree prune` dropped the dead entries; their branches stay.
      Open: `export-configure-text` holds 12 changed files and 1 untracked file found nowhere
      else, so it stays until the maintainer saves or drops that work.
- [x] Exclude `.claude/worktrees` from the docs build, lint and search configs. **Done:**
      `.gitignore` (so editors and ripgrep skip them), ESLint and Prettier (already), the docs
      `srcExclude` and dev-server watcher.

---

## Reviewed carryover from the older plans

These are scoped follow-ups from the [carried-over ledger](carried-over.md). The
source IDs identify the historical rows. Where an existing story already owns the work, use this
checklist as its acceptance detail, not as a second feature commitment.

### Carryover for native charts and customization

Prioritize with V3-D2 and V3-C2. Exploratory items below are not release blockers by default.

- [ ] `plan.md:581` — Evaluate extruded layout box shapes with lit materials alongside 3D-native charts.
- [ ] `plan.md:945` — Decide whether a developer-facing deuteranopia palette warning complements the contrast tooling.
- [ ] `plan.md:993` — Investigate custom marker texture fills without paying for an atlas in normal bundles.
- [ ] `plan.md:1009` — Decide public forward and inverse coordinate projection helpers under the existing V3-D2 object API.
- [ ] `plan.md:1010` — Define whether caller-owned three.js objects participate in picking and hover, and document the supported contract.
- [ ] `plan.md:1058` — Add a size legend for variable-size points or document which supported alternatives cover it.
- [ ] `plan.md:1165` — Evaluate a deterministic beeswarm layout option alongside current random strip jitter.
- [ ] `plan.md:1258, backlog.md:1070` — Add an Express figure-factory dendrogram with a defined linkage/distance contract or explicitly narrow the supported methods.
- [ ] `plan.md:1259` — Add an example combining a clustered heatmap and row/column dendrograms after the factory is available.
- [ ] `plan.md:1292` — Evaluate 3D extrusion for candlesticks with a representative view and lighting.
- [ ] `plan.md:1310` — Evaluate 3D funnel/pyramid shapes and depth in the native chart catalogue.
- [ ] `plan.md:1319` — Evaluate a 3D-native gauge and its material/lighting behavior.
- [ ] `plan.md:1340` — Evaluate layered hierarchy extrusion and depth steps in the 2.5D/3D chart catalogue.
- [ ] `plan.md:1348` — Prototype a city treemap with tile height mapped to a second measure.
- [ ] `plan.md:1369` — Evaluate extruded hierarchy ribbons in the existing 2.5D view.
- [ ] `plan.md:1421` — Decide which mesh loaders belong in examples versus a separately loaded public helper.
- [ ] `plan.md:1432` — Track animated streamtube flow, worker calculation and hover fallback independently from static tubes.

### Carryover for performance evidence

Use V3-W1, V3-S1 and V3-S2 for comparative evidence, and preserve the related V2-C2/V2-C3 measurements.

- [ ] `plan.md:441` — Measure a controlled 2,000-label troika workload including update cost and cleanup.
- [ ] `plan.md:442` — Measure nine scissored viewports against separate contexts. Shared rendering has shipped, but the original comparative measurement is not established here.
- [ ] `plan.md:859` — Measure rectangular and polygonal selection over one million indexed points against the 50 ms target.
- [ ] `plan.md:904` — Record the 10 × 10k traces, 100 points/frame streaming workload with real draw and frame pacing, not CPU-only jsdom.
- [ ] `plan.md:1133` — Evaluate opt-in zoom-dependent histogram rebinning without changing default bin stability.
- [ ] `plan.md:1138` — Keep GPU density binning for million-point inputs in V2-C3/V3-S1, with a CPU comparison.
- [ ] `plan.md:1210` — Keep the 4096² heatmap first-draw gap and 60 fps pan target with V2-C2. Re-measure against a matched 2×2 chart.
- [ ] `plan.md:1500` — Implement scatter point-density LOD under V2-C3/V3-S1. Do not silently replace normal scatter behavior.
- [ ] `plan.md:1529` — Check which thick-line paths still need packed per-vertex colors or a constant-color fast path.
- [ ] `plan.md:1530` — Profile per-fragment dash interval lookup against the existing thick-line shader on the same hardware.
- [ ] `plan.md:1531` — Re-run the thick-line comparison against Line2 before carrying forward the old solid/dashed targets.
- [ ] `backlog.md:235` — Reduce the remaining troika glyph generator context cost in shared rendering, or document the accepted budget.
- [ ] `backlog.md:252` — Reproduce the post-restore GL buffer warning on current three.js before changing the restore path.
- [ ] `backlog.md:542` — Keep the 4096² upload/memory gap in V2-C2 and compare packed and incremental upload options.
- [ ] `backlog.md:1132` — Re-run key graph numbers on an idle reference runner and record machine/load evidence.

## Suggested waves

**Queue review (2026-12-11).** V3-W3 can use V2-E1's first-frame and schema-loss results. Its
visual-tolerance measurements and V2-I1 playground integration remain open. The remaining
V3-Y1 work needs named screen-reader platforms and human participants. V3-W1 needs the reference
devices for published cross-machine numbers, and V3-P1 depends on the approved PyPI release in
V2-H1. The local task coverage and grading work in V3-AG9 can proceed before any paid model run.

**Queue update (2026-12-12).** V3-W3 has local comparative rendering, diagnostics and release
report wiring. The pinned corpus run completed and its per-trace results are in the reference.
V3-AG9 has 200 tasks with all 600 offline reference checks passing and a locally verified
nightly subset. The Plotly.js comparison verified 146 shared tasks and the D3 pilot verified nine
checks across three libraries. Paid runs and headless graph and tile-map support remain open.

Up to four agents per wave, as in `backlog.md`. Items in one cell are independent.

| Wave | Items                                           | Notes                                                                       |
| ---- | ----------------------------------------------- | --------------------------------------------------------------------------- |
| V0   | V3-AR4, V3-AR1, V3-AR2, V3-AG1                  | Clean house and the cheapest agent win. Days, not weeks.                    |
| V1   | V3-AG2, V3-AG5, V3-AG12, V3-W4                  | The agent-facing contract: schema, errors, safety. No rendering needed.     |
| V2   | V2-D3 then V3-AG3, V3-W1, V3-D2, V3-Y1          | Headless rendering unlocks the CLI. Benchmarks and the audit run alongside. |
| V3   | V3-AG4, V3-AG9, V3-W2 + V3-W3, V3-P1            | MCP server and the eval; the "why" page once benchmarks exist.              |
| V4   | V3-S1, V3-S2, V3-D1, V3-AG6 + V3-AG7            | The headline features.                                                      |
| V5   | V3-W5, V3-AG8 + V3-AG10, V3-AG11, V3-S3 + V3-S4 | Demos built on V4, and the agent features the eval says matter.             |
| V6   | V3-C1–C3, V3-Y2 + V3-Y3, V3-P2 + V3-P3, V3-D3   | Catalogue, accessibility depth, Python reach.                               |

Critical paths: V2-D3 → V3-AG3 → V3-AG4 → V3-AG11, and V2-C1 → V3-W1 → V3-W2. V3-AG9 should
start as soon as V3-AG3 can render, because its results reorder the rest of Track AG.

## ID map: v2 items this file depends on or promotes

| v2 item                             | Here                         | Change                                 |
| ----------------------------------- | ---------------------------- | -------------------------------------- |
| V2-I5 `llms.txt`, attribute index   | V3-AG1, V3-AG2               | P1 → P0                                |
| V2-D3 headless rendering, CLI       | V3-AG3                       | P1 → P0; decision 4 picks the approach |
| V2-C3 GPU 2D binning                | V3-S1                        | P1 → P0                                |
| V2-C5 incremental append            | V3-S2                        | P1 → P0, as a public API               |
| V2-C11 OffscreenCanvas              | V3-S5                        | unchanged (P2)                         |
| V2-E1 corpus runner                 | V3-W3                        | result published as a claim            |
| V2-E2 loss-aware import             | V3-AG3 `convert`             | exposed to agents                      |
| V2-E19 beeswarm                     | V3-C2                        | P2 → P1                                |
| V2-H1 PyPI, V2-H2 two-way sync      | V3-P1, V3-P2, V3-P3          | prerequisites                          |
| V2-I1 playground                    | V3-W3 "try it on your chart" | adds a compare view                    |
| V2-K3 shader hooks, post-processing | V3-D3 (narrow part)          | shadows and AO only, P1                |
| V2-B8 plugin API freeze             | V3-D2, V3-C3                 | prerequisite                           |
| V2-J1 real devices                  | V3-W1                        | prerequisite for the phone run         |

## How this was put together, and what was not checked

One read-only pass over the tree at 2f42238 plus its uncommitted changes. Nothing was built, run or
benchmarked for this file.

- **Checked directly:** the absence of plotly.js in `tools/bench`, of `AGENTS.md`/`CLAUDE.md` and
  of `llms.txt`; the size and dialect of both `plot-schema.json` copies; the `Issue` type and the
  validator's signature; `chart.describe()`, `datasets`, `styleRules` and the link protocol
  allowlist; the stub status of the d3, Chart.js, three.js-objects and extending pages; the
  stale worktree count; the Plotly compatibility totals.
- **Taken from documents, not measured:** every Holochart performance figure (one M1 Max, a busy
  machine) and the bundle sizes.
- **From general knowledge, to be confirmed by V3-W1 and V3-W2 before any page states them:** how
  plotly.js and d3 render (SVG versus WebGL per trace), browser WebGL context limits, and Plotly's
  accessibility. The comparison table in Part I is a hypothesis until those pages exist.
- **Not looked at:** user demand and the issue tracker. The agent track rests on a bet (decision
  1); V3-AG9 is what tests it.
