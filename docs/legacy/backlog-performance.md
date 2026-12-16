> **Archived (2026-12-15): not the current plan.** Kept for history and for the story IDs that code and commits cite. Current work is in [backlog.md](../../backlog.md); see the [legacy index](README.md).

# Holochart backlog: charts that load instantly

This backlog is about one thing: when a page with a Holochart chart loads, the chart should be
there at once. Other speed work (pan, zoom, streaming, 100M points) is in `backlogv2.md` Track C
and `backlogv3.md` Track S. This file covers the time from navigation to a drawn chart: the bytes
downloaded, the script parse, and the work before the first frame. Track R is the epic that
reorganizes the code into smaller modules, so a page imports only what it draws.

Item IDs start with `PL-` (page load). Priorities: P0 is needed before "instant" can be
claimed, P1 makes it hold up, P2 is later. Sizes: S (days), M (a week or two), L (several
weeks), XL (a quarter).

---

## Where page load stands (measured 2026-12-08)

### Method

Measured on Linux in headless Chromium (the Playwright build in this repository), with WebGL on
SwiftShader. SwiftShader runs WebGL on the CPU, so the three.js, shader and glyph costs below are
higher than on a real GPU. Treat them as proportions, not as what a user sees. Real devices are
item PL-M2.

The page loads `holochart.iife.min.js` with a classic `<script>` tag and draws one chart. The
server sends files Brotli-compressed (quality 11) with long-lived cache headers. Timings are
medians of five runs. "Total" runs from navigation to the second animation frame after
`chart.ready`. A first visit has empty caches. A repeat visit has the script in the HTTP cache
and V8's code cache. Network throttling follows Lighthouse: Fast 4G is 9 Mbit/s with 40 ms
latency, Slow 4G is 1.6 Mbit/s with 150 ms latency, and both slow the CPU 4×.

The existing `pnpm bench:gpu` startup case starts its clock after the module has been imported.
It does not include download, parse or script evaluation, so it cannot see most of what follows.

### Time to a drawn chart

A 50-point line chart with a title, 640 × 400 pixels, in milliseconds:

| Profile                | Visit  | Download | Parse and run script | `createChart` | To `ready` | Total |
| ---------------------- | ------ | -------: | -------------------: | ------------: | ---------: | ----: |
| Desktop, no throttling | First  |       12 |                  121 |            14 |        421 |   604 |
| Desktop, no throttling | Repeat |        0 |                   36 |             9 |        345 |   408 |
| Fast 4G, 4× CPU        | First  |      534 |                  365 |            70 |      1,015 | 2,059 |
| Fast 4G, 4× CPU        | Repeat |        0 |                  188 |            48 |        766 | 1,098 |
| Slow 4G, 4× CPU        | First  |    2,855 |                  449 |           103 |      1,558 | 5,146 |
| Slow 4G, 4× CPU        | Repeat |        0 |                  234 |           223 |      2,268 | 3,200 |

A four-bar chart takes 465 ms on desktop, 2,225 ms on Fast 4G and 6,221 ms on Slow 4G (first
visit). The Slow 4G repeat-visit row was noisy.

Three findings:

- **Most of the wait comes after the script has run.** On desktop, 421 of 604 ms come between
  `createChart` and `ready`. That time goes to WebGL setup, shader programs, the default font,
  glyph generation and accessibility text (below).
- **On a phone connection, download time comes first.** The script transfers 554 kB. On Slow 4G
  that alone takes 2.9 s.
- **The code cache helps, but is not enough.** On a repeat visit, parse and run drop from 121
  to 36 ms, but the total only drops from 604 to 408 ms.

### What runs before the first frame

These are CPU profiles of three desktop loads of the line chart. Self time is attributed to
source files through the script's source map. The profiler's 0.1 ms sampling adds overhead, so
read the figures as shares, not durations.

| Where                                                             | ms (avg) | What it is                                                        |
| ----------------------------------------------------------------- | -------: | ----------------------------------------------------------------- |
| three.js (`three.module.js`, `three.core.js`)                     |      489 | WebGL state, shader program setup; inflated by SwiftShader        |
| Idle                                                              |      547 | Waiting: the font download, worker start-up, timers               |
| `webgl-sdf-generator`                                             |      157 | Glyph distance fields for the labels, on the main thread          |
| Garbage collection                                                |      127 |                                                                   |
| `holochart-a11y.iife.min.js` and `runtime/src/a11y/text.ts`       |      112 | The chart description, built and its script fetched at first draw |
| `render/src/primitives/text-metrics.ts`                           |       32 | Measuring label text                                              |
| `themes/src/plotly.ts`                                            |       32 | Building the default template                                     |
| `core/src/coerce/color.ts`                                        |       20 | Parsing colors                                                    |
| The rest of Holochart (runtime, core, render, components, traces) |     ~200 | Defaults, layout, axes, the pipeline                              |

A single line chart starts these requests:

- the main script (554 kB transferred);
- `holochart-a11y.iife.min.js`, the accessibility add-on, before the chart is ready;
- `fonts/texgyreheros-regular.otf` (133.6 kB, 52 kB with Brotli). It is requested twice: once
  as a CSS font for text measurement and once by the text worker. With caching headers the
  second request is a cache hit; without them it downloads twice;
- 14 `blob:` URLs: two worker scripts and twelve others, created from inlined data at start-up.

### What the main script contains

`holochart.iife.min.js` is 2,163.5 kB minified, 708 kB with gzip (level 9) and 567 kB with
Brotli (quality 11). Its size budget is 712.5 kB gzip, and it is at 711.6 kB. By source
package, from its source map:

| Package                                                  | kB minified | Share |
| -------------------------------------------------------- | ----------: | ----: |
| `three`                                                  |       553.2 | 25.6% |
| `render`                                                 |       220.0 | 10.2% |
| `core`                                                   |       192.8 |  8.9% |
| `traces-basic`                                           |       181.3 |  8.4% |
| `runtime`                                                |       179.1 |  8.3% |
| `traces-stats`                                           |       171.0 |  7.9% |
| `components`                                             |       166.1 |  7.7% |
| `traces-hier`                                            |        89.7 |  4.1% |
| `troika-three-text`                                      |        87.4 |  4.0% |
| `express`                                                |        85.1 |  3.9% |
| `traces-sci`                                             |        81.4 |  3.8% |
| `traces-finance`                                         |        68.2 |  3.2% |
| `themes`, `bidi-js`, d3 helpers, `earcut`, `flatbush`, … |        68.2 |  3.2% |

A line chart uses none of `traces-stats`, `traces-hier`, `traces-sci`, `traces-finance` or
`express`. That is 495 kB minified, 23% of the file, downloaded and parsed for nothing.

The ESM path is no smaller by default. `import … from '@mk7s/holochart'` registers every 2D
trace family: 520 kB gzip initial, and three.js is on top of that. A smaller path exists:
`createChart` and `register` from `@mk7s/holochart-runtime` plus `scatter` from
`@mk7s/holochart-traces-basic` come to 163 kB gzip, plus three.js. But it needs three internal
package names, and it isn't what the docs lead with. `@mk7s/holochart` has subpaths only for
`share`, `geo`, `graph`, `decisiontree`, `distributions`, `plotly` and `global`.

Earlier measurements agree. The C2 audit (`backlogv2.md` V2-C2) measured an empty chart at a
120 ms median after import on an M1 Max, attributed to context creation, shader first use, text
metrics, the text worker, garbage collection and font loading.

---

## What "instant" means

Proposed targets, for the owner to confirm (decision 1). They apply to a line, bar or pie chart
with up to 10,000 points:

| Measure                                             | Today (this machine)    | Target                   |
| --------------------------------------------------- | ----------------------- | ------------------------ |
| Something chart-shaped visible                      | When the chart is ready | First paint of the page  |
| Interactive chart, desktop, first visit             | 604 ms                  | ≤ 250 ms                 |
| Interactive chart, Fast 4G with 4× CPU, first visit | 2,059 ms                | ≤ 1,000 ms               |
| Interactive chart, Slow 4G with 4× CPU, first visit | 5,146 ms                | ≤ 2,500 ms               |
| Bytes for one 2D chart type (Brotli, with font)     | 554 + 52 kB             | ≤ 300 kB; ≤ 200 kB later |
| Main-thread task during load                        | Not measured            | None longer than 50 ms   |
| Layout shift when the chart arrives                 | Not measured            | CLS 0                    |

The first row matters most. A chart that shows a correct picture at first paint and becomes
interactive a moment later reads as instant, however long the JavaScript takes. Track P does
that. Tracks B, C and R make the interactive chart arrive sooner.

The bytes target has two steps. The smallest path today, core plus scatter, is 139 kB with
Brotli before three.js; three.js is a quarter of the script, roughly another 145 kB with Brotli
if it compresses like the rest (an estimate). So 300 kB is reachable by splitting alone, and
200 kB needs less of three.js in 2D (PL-B4, PL-B5).

---

## Decisions for the owner

Recommendations first.

1. **Adopt the targets above, measured on real devices.** Headless SwiftShader numbers are good
   for regressions, but not for claims. Publish only what a mid-range phone and a laptop with an
   integrated GPU measure (PL-M2).
2. **Make the poster the default answer to "instant".** Every path that knows the figure ahead
   of time (the CLI, Python, share links, embeds, the docs) can send a picture of the chart with
   the page. That gets the chart on screen at first paint, which code splitting alone never will
   (Track P).
3. **Keep one all-in-one script, but make the default script small.** Script-tag users like
   having one file. Keep it as `holochart-all.iife.min.js` for offline and inlined use, and make
   `holochart.iife.min.js` a core script that loads chart families from next to itself, as the
   share, slides, raster and accessibility add-ons already do (PL-B1). This changes what the
   default file contains, so it needs a release note.
4. **Allow import changes before 1.0.** Track R adds new import paths and keeps
   `@mk7s/holochart` as the everything-entry. Nothing existing breaks, but the docs will lead
   with the small imports. Do it during the alpha, while changes are cheap.
5. **Text for the first frame should not wait for the bundled font.** Draw the first frame's
   labels with a system font or a font already on the page, then switch to the bundled font if
   the figure asks for it. This affects the default look (ADR-021), so it is your call. The
   alternative is a subset font small enough to inline (PL-B2).
6. **Spike a 2D path without three.js, then decide.** three.js is a quarter of the script and
   the largest CPU block in the profile. A 2D chart uses little of it. Removing it from the 2D
   path is the largest single gain, and also the largest risk. Fund a two-week spike (PL-B5)
   before committing to it.

---

## Track M: measure page load

### PL-M1 — A page-load benchmark with budgets in CI · P0 · M · 🟡 Local gate verified, hosted CI pending (2026-12-08)

Nothing measures navigation-to-chart today. Add it to `tools/bench`.

- [x] A runner that serves the built files (script tag, and an ESM app built with Vite), loads a
      page with one chart, and records download, parse and run, `createChart`, `ready`, and the
      next frame. Use the Fast 4G and Slow 4G profiles above, first and repeat visits, and the
      line, bar, heatmap, pie and scatter (10,000 points) charts. — `pnpm bench:load`
      (`tools/bench/src/load.ts`, `tools/bench/src/load/`). It also records the HTML phase, up
      to the first script request. A repeat visit runs in a new browser profile on disk, because
      Playwright's in-memory contexts keep no V8 code cache: it loads the page twice in tabs it
      closes, then measures a third tab, so the earlier pages' teardown doesn't overlap it. With
      the code cache, the script-tag page's parse and run fell from about 200 ms to about 33 ms
      on this machine. `--profiles desktop,fast-4g,slow-4g` adds the throttled profiles; the default is
      desktop only, which is what CI gates.
- [x] Record every request made before `ready`, with its size. A new request or file at start-up
      fails the check unless the ledger names its cause. — `STARTUP_REQUESTS` in
      `tools/bench/src/load/policy.ts`, per delivery and figure, each entry with a count, a date
      and a cause. A new request, or one made more often, fails; one that is gone is flagged so
      the entry can be removed. The ESM app's script chunks are counted as `esm/assets/*.js`
      rather than named, because their names follow the bundler's chunking. `--print-requests`
      lists what a run saw.
- [x] An optional CPU profile, with self time attributed to source files through the source
      map, to explain changes. — `--cpu-profile <case>` (default `script.line.desktop.first`,
      `none` to skip), shown in the report by package and by file.
- [x] Budgets in the ledger of `tools/bench/src/ci/policy.ts`, with the same rule as bundle
      size: a relaxation names a measured cause. Add a PR comment with deltas, and keep the
      results as CI artifacts. — The budget is in `tools/bench/src/load/policy.ts` instead,
      because it has a different form: a desktop case fails when its median total grows by
      both 50 ms and 10% over the base branch on the same runner, and is flagged when it grows
      by only one of them. The `load-bench` job in `.github/workflows/ci.yml` builds the base and
      the head, measures both with the head's harness, comments on the PR and keeps both reports
      for 90 days.
- [x] Count main-thread tasks over 50 ms (Long Tasks API) and layout shift (CLS).

Not done: the CI job has not run on GitHub yet, so its duration and its noise on a hosted runner
are unknown. Tune the budget, or the number of samples, after its first runs.

Local gate verification (2026-12-08): using the same browser and runner, a synthetic regression
raised the median desktop first-visit line chart from 716 ms to 2,528 ms and requested one extra
script. Both changes were reported and the benchmark exited 1. The JSON now includes each
response's encoded byte count where available, and the request ledger checks all measured
first-visit profiles, not just the first one. This is a regression harness check, not a user-facing
performance claim.
The twenty desktop combinations (both deliveries, five charts, first and repeat visits) also
completed with no startup ledger findings.

Integration check (2026-12-13). A clean checkout of `8d442af2` reproduced 48 JavaScript
requests for ESM line and 50 for ESM pie. The integration branch loaded 57 for line, bar,
heatmap and scatter, and 59 for pie. Vite 8.3 source maps account for the net nine additions
in Render (four), Runtime (one), Basic traces (three) and Hierarchy calc (one). These
include chunks shared by lazy text, worker and streaming code. The script bodies grew
from 631,547 to 635,355 Brotli bytes for line and from 634,436 to 638,268 for pie.
`STARTUP_REQUESTS` records the measured counts and their cause. After a clean package
build, the local desktop run passed the request gate across 60 samples covering both
delivery modes, all five figures, and first and repeat visits. Track R tracks reducing
the ESM count.

**Request ledger follow-up (2026-12-13).** The build at `1d7b7e52` already fetched 61 ESM
scripts for line, bar, heatmap and scatter, and 63 for pie. Source maps attribute the four
extra requests to axis geometry, shared editing, the lazy view helper and a chunk shared by
annotation schema and colorbar layout. The ledger records that baseline and the single
additional heatmap request from [PL-R4](#pl-r4--components-loaded-when-the-figure-uses-them--p1--m).

Acceptance: a PR that adds 50 ms to the desktop first visit, or a new start-up request, is
flagged before merge.

### PL-M2 — Real devices, once per release · P0 · S · 🟡 Fixtures verified, hardware pending (2026-12-08)

- [ ] A mid-range Android phone (Moto G class) on a real 4G connection, and a laptop with an
      integrated GPU, measured by hand with the PL-M1 pages, using remote debugging or a hosted
      device lab.
- [ ] Record the device, browser version and network with each number. Use these numbers, not
      SwiftShader ones, for the performance guide and anything published.

`pnpm bench:load:devices` exports the PL-M1 fixtures for a device browser, with a local JSON
capture after each chart draws. Both script-tag and ESM captures were verified in Chromium. The
[release runbook](../perf/page-load-release.md) records the collection protocol and required
device and network metadata. No physical Android was attached, and an integrated GPU in the
available desktop does not establish the laptop result. Both physical-device rows remain open.

### PL-M3 — Web Vitals on the docs site · P1 · S · 🟡 Local audits verified, hosted CI pending (2026-12-08)

- [x] Lighthouse CI on three docs pages with live charts (a chart type page, a dashboard guide,
      the playground). Track LCP, TBT, INP and CLS per PR.
- [ ] The performance guide (`apps/docs/guides/performance.md`) gets a "Page load" section with
      the real-device numbers and what users can do about them (Tracks P and B). The guidance is
      in place. The real-device numbers are pending PL-M2.

`pnpm bench:load:docs` ran against all three built pages. It reports lab navigation LCP, TBT and
CLS and an Event Timing measurement after three scripted chart interactions. The CI docs job
writes a summary and uploads raw Lighthouse JSON. The local smoke run observed CLS of 0.737 on
the playground, compared with 0.035 on the line-chart page and 0.013 on the dashboard guide.
These are individual lab observations, not field Web Vitals or device baselines.

---

## Track P: paint before JavaScript

### PL-P1 — Posters: a picture of the chart that the live chart replaces · P0 · M · 🟡 Raster parity verified, vector parity open (2026-12-13)

When the page has a picture of the chart, the chart is visible at first paint. The live chart
takes over when it is ready, at the same position and size.

- [x] `<holo-chart>` accepts a direct child with `slot="poster"`. An image or inline SVG stays
      visible until the live chart draws. Give both the same box and fade only if the visitor
      allows motion. Clearing the chart or losing access to WebGL2 leaves the poster available.
- [x] `holochart render --poster -o <new-directory>` writes a vector SVG when the chart can be
      rendered without raster layers. Otherwise it writes lossless WebP at 1× and 2×.
- [x] The generated HTML carries the chart's description as alternative text, so a screen reader has it
      before the script loads.
- [ ] A visual test showing the poster and the first live frame match within the existing
      tolerance for the gallery's 2D examples. Grouped bars and scatter pass. Pie remains open.

The pinned Chromium handoff test used the Slow 4G profile and verified a visible poster before
the element script, identical poster and canvas bounds, and zero layout shift. Firefox and WebKit
also passed the handoff, motion and no-WebGL2 cases. The CLI test checked the SVG and WebP sizes
and escaped alternative text. The full Chromium bundle suite passed 107 cases and skipped one
native clipboard test. All 122 size gates and 36 API reports passed. The ESM and classic element
entries measure 1.75 kB and 1.27 kB gzipped. The
[integration guide](../../apps/docs/guides/frameworks.md#paint-a-poster-before-the-scripts-load) shows
the HTML and CSS.

**Raster parity (2026-12-13).** Chromium matched the live pixels for grouped bars, scatter,
donut, heatmap and 3D scatter when the live page and exporter used matching font-rendering
flags and the raster was encoded losslessly. The default WebP encoder failed the localized visual check on
all five. In the probe the heatmap's WebP grew from 8.2 to 13.4 kB with lossless encoding,
and the 3D scatter grew from 10.8 to 35.1 kB. The CLI now uses lossless encoding for its
raster posters. The Chromium CLI test compared 1× and 2× heatmap posters with their
PNG exports pixel for pixel. Scoped verification ran 3,847 unit tests. All 20 headless
browser checks, eight export interaction checks, five visual comparisons, 36 API reports
and 124 workspace size gates passed. The raster companion measured 2,997 bytes against
its 3,000-byte cap. The vector SVG comparison still exceeds the existing window tolerance,
with the largest differences around labels and legend symbols.

**Vector parity (2026-12-13).** SVG uses fractional text placement and snaps rectangles in the
same bottom-up coordinates as the GPU. The fixes correct font hinting in Chromium and a
one-pixel shift in the grouped bar legend. The grouped bar comparison improved from 411 to 89
differing pixels, with 11 in the worst 32 px window. Scatter improved from 449 to 109, with nine
in its worst window. Both pass the existing 16-pixel window limit and now have visual tests.
The donut improved from 679 to 236 differing pixels, with 35 in the worst window around an
inside percentage label. Using the SDF caret positions for SVG glyph placement still left
35 differing pixels in that window. A 12-fixture Chromium sample included bars, scatter, pie,
line, area, box, histogram, funnel, polar and shapes. Every PNG matched its live frame pixel
for pixel. The two gated SVG fixtures passed, and the other ten had 17–90 differing pixels in
their worst windows. Titles and small labels still account for most of the remaining differences.

Scoped verification passed 3,869 unit tests, all 127 Node 22 size gates and 37 API reports. Chromium
passed 115 bundle cases with one clipboard skip and 26 SVG and PDF interactions. Six visual cases
passed with one example tagged to skip. Firefox and WebKit each passed the three focused SVG
checks. The lazy SVG exporter measures 9.36 kB against its existing 9.4 kB limit.

Acceptance: on the PL-M1 pages with a poster, the chart is visible at first paint on Slow 4G,
and swapping in the live chart causes no layout shift.

### PL-P2 — `<holo-chart>`: a custom element with lazy start-up · P0 · M · 🟡 Element verified, chart-code split pending (2026-12-13)

- [x] A custom element that takes the figure inline (`<script type="application/json">`) or by
      URL, shows its poster, and starts the live chart when it scrolls near the viewport or the
      user interacts with it (`loading="lazy" | "eager" | "interaction"`).
- [ ] It loads the chart code only when needed: through Track R's automatic loading for ESM, or
      next to the script for the script tag.
- [x] It works when rendered on the server: no `window` access when imported, and the poster
      markup can be produced at build time.
- [x] Builds on `config.offscreen` and the `IntersectionObserver` in `RenderRoot`
      (`backlogv3.md` V3-S4), which already release charts out of view.

Local status (2026-12-13). The element creates the live chart near the viewport or on pointer
input or focus. URL figures are requested at activation, and pending requests are canceled when
superseded or detached. Figure properties and attributes retain their eager default. The
element uses its own pre-mount observer and hands the configured offscreen policy to
`RenderRoot` after mounting. Chromium, Firefox and WebKit verified the startup modes, inline
and URL figures, and the poster handoff. The full Chromium bundle suite passed 112 cases
with one native clipboard skip. The installed Node package verified server import and
registration without a DOM. The existing classic entry is 1.47 kB gzipped under its 1.5 kB
cap. The 124 size gates include the 902 B ESM and 869 B classic startup assets.
The main chart code still arrives through the full ESM import or the classic main script.
Deferring those chart bytes depends on PL-R6 and PL-B1.

### PL-P3 — Posters wherever the figure is known ahead of time · P1 · M · ✅ Verified locally (2026-12-13)

- [x] Python: the Plotly renderer includes a PNG alongside the notebook widget when the local
      exporter can render it. The same PNG survives saving the notebook and exporting to HTML.
- [x] Published short links and the embed page use the V4-L5 preview PNG before the renderer
      draws. A fragment link has no server-side figure from which to generate a preview.
- [x] Docs: every current live embed has a build-time poster. The gallery generator now also
      captures the eight docs demos that sit outside the gallery and visual baselines.
- [x] MCP: `render_figure` accepts `poster: true` and returns an accessible `<img slot="poster">`
      in `structuredContent.posterHtml`, with the same bytes as the PNG image result.

The docs inventory checked 633 direct live embeds across 591 examples. The eight new WebP
posters also passed generation in pinned Chromium. Regenerating the two locale posters uses the
examples' versioned Unicode fallback fonts. The docs build serves the saved images as assets.
The built pages displayed all eight images with JavaScript disabled. With scripts held, the
streaming guide displayed its image and removed it once the live canvas was ready.

The default Python Plotly renderer saved a real PNG in the same MIME bundle as the widget, and
nbconvert included it when widget state was absent. Explicit `static=False` keeps live-only
output. An unavailable exporter leaves the live widget usable in automatic mode. The Python
suite passed 57 tests with one optional Streamlit skip, and Ruff and mypy passed.

The packaged MCP poster decoded with JavaScript disabled. It used the same PNG at 640 × 400
pixels, with a 320 × 200 CSS box and alt text from the figure description. All 20 headless bundle
checks, 36 API reports and 124 size gates passed. The published preview route suite passed all
eight checks. Scoped verification passed 67 tests, and the gallery and page checks passed.

---

## Track B: ship fewer bytes

### PL-B1 — A small default script; chart families loaded on demand · P0 · L

- [ ] Split `holochart.iife.min.js` into a core script (runtime, render, components, themes,
      three.js and the basic traces) and one add-on per family (`stats`, `hier`, `sci`,
      `finance`, `express`). They are built with the add-on plugin in
      `scripts/build/iife-split.ts`, which checks that each add-on contains only its own code.
- [ ] `createChart` looks at the figure's trace types, loads the add-ons it needs from next to
      the script (`companion()` in the classic feature loader), and draws when they arrive.
      `Holochart.preload(['heatmap'])` lets a page request them early.
- [ ] Keep `holochart-all.iife.min.js` as a single self-contained file. The headless exporter
      and the inlined MCP App view keep using it.
- [ ] Size rows for the core script and each add-on, with ledger entries. The core script's
      budget is set from the measurement, not raised from 712.5 kB.

Acceptance: a line chart page loads at most two scripts (core, plus none or one add-on) and
transfers ≤ 70% of today's bytes, measured by PL-M1.

### PL-B2 — The default font: smaller, one fetch, not blocking · P0 · S · 🟡 One-transfer pilot verified, CSP parity open (2026-12-13)

- [ ] Fetch the font once, and share the bytes between the CSS `FontFace` used for text
      measurement and the text worker. Today it is requested twice.
- [ ] Ship WOFF2 where the text engine can read it, or decompress WOFF2 in the worker. Otherwise
      ship a Latin subset (digits, punctuation, ASCII letters) that is small enough to inline,
      and load the full face only when a label needs a glyph outside the subset.
- [ ] Combined with decision 5: the first frame doesn't wait on a font download.

Acceptance: the font adds ≤ 15 kB to the first visit, and `ready` doesn't wait on a network
request for it.

Format pilot (2026-12-08): the full regular face is 52,374 bytes as Brotli-compressed OTF and
52,144 bytes as WOFF2. WOFF2 alone does not reach the target. A [FontTools subset](https://fonttools.readthedocs.io/en/latest/subset/index.html) with ASCII and common
chart punctuation measured 9,539 bytes Brotli or 11,181 bytes as Brotli-compressed base64, before
the loading code. The four faces each fit individually. The one-fetch path, glyph-coverage
fallback, and nonblocking first-frame behavior are not implemented by this pilot.

Browser follow-up (2026-12-13). A real HTTP server counted the CSS `FontFace` load and
the text worker's XMLHttpRequest. All three engines transferred the face twice with
`Cache-Control: no-store`. Immutable same-origin caching reduced this to one transfer in
Chromium and Firefox. WebKit still transferred it twice. A scratch prototype that supplied
one fetched buffer to `FontFace` and used a local URL for the worker transferred one copy
in all three. It changes how the CSS face is loaded, so the production path still needs a design
that preserves the published font and worker CSP behavior.

A FontTools 4.69.1 subset covering printable ASCII and common plot punctuation measured
9,337–9,887 bytes per Brotli-compressed face, or 10,880–11,743 bytes as compressed base64.
Using it as a self-hosted font drew axes, Latin punctuation and rich text in all three
engines under the no-blob policy. The sampled Canvas text widths matched the full font,
with 826–967 differing pixels per 540 × 360 screenshot. Glyph fallback, visual parity
and first-frame readiness remain open. Decision 5 still governs a fallback that changes
the default first frame.

**Shared font bytes (2026-12-13).** A classic-script prototype supplied the same fetched
buffer to the CSS face and Troika's font cache while keeping the original font URL as the
cache key. Chromium, Firefox and WebKit each requested the regular face once with
`Cache-Control: no-store`, both with the text worker and with main-thread typesetting.
Sampled text widths matched in all three engines. Chromium and Firefox screenshots were
identical. WebKit differed by 10 of 194,400 pixels in the sample.

With `font-src 'none'` and `connect-src 'self'`, the current CSS face was denied in all
three browsers. The binary prototype registered it. Preserving the font policy remains
open for the default delivery path. Starting the existing URL loads in parallel still
transferred two copies with `no-store`. It also produced a second immutable request in
Firefox's XMLHttpRequest case, and WebKit retained two immutable transfers whether the
raw request ran on the main thread or in the worker.

### PL-B3 — Serve it well: compression, preload, CDN guidance · P1 · S · 🟡 Package verified, hosted sharing pending (2026-12-13)

- [x] Build and pack `.br` and `.gz` files next to every script in `dist/`, for servers that serve
      precompressed files. The copies ship with the next npm release.
- [x] A docs section on loading: `defer`, `<link rel="preload">` for the script and font,
      `preconnect` to the CDN, and which jsDelivr and unpkg URLs serve Brotli.
- [ ] Check that every file loaded at start-up has immutable caching headers on the docs host
      and the share service.

**Compression and cache audit (2026-12-13).** All 37 raw scripts kept their SHA-256 digests
after adding Brotli and gzip copies. The main classic script is 2,225,068 bytes uncompressed,
567,214 bytes as Brotli and 712,003 bytes as gzip. The npm tarball grew from 3.44 MB to 6.04 MB.
Chromium loaded the same self-hosted script URL once and drew the chart with each of the three
encodings. The [performance guide](../../apps/docs/guides/performance.md#serve-scripts-and-fonts)
records both CDN URLs and the observed encodings.

The live line-chart docs page returned immutable, one-year caching for all 57 hashed assets
observed around first draw. HTML, the icon stylesheet, logo and gallery images used
revalidation. The public shared-viewer page and its assets returned 404, so the hosted share
cache check remains open. The local Pages configuration allows unversioned viewer scripts to
revalidate. Immutable caching for those scripts requires versioned URLs.

`pnpm verify`, docs lint, lint for the 19 packed packages, all 36 API reports and all 124 bundle
size gates passed. The Chromium bundle suite passed 114 checks with one existing clipboard skip.
All 18 installed-package checks passed, including byte comparisons for all 74 compressed copies.

### PL-B4 — Use less of three.js in 2D · P1 · M · ✅ Verified locally (2026-12-13)

three.js is 553 kB minified in the script. `WebGLRenderer` pulls in the full material, light,
shadow and texture system, even for 2D charts that draw instanced quads and lines.

- [x] List which three.js modules the 2D path uses, and which come in only through
      `WebGLRenderer`'s imports.
- [x] Move 3D-only imports (lights, shadows, presentation effects, `MeshStandardMaterial`) behind
      the 3D add-on, and add a check that the 2D core script does not contain them.
- [x] Measure the result and report it as input to PL-B5.

**Module audit (2026-12-13).** In the baseline classic 2D script, source-map spans attribute
207,806 generated bytes to `three.core.js` and 361,289 to `three.module.js` in Three.js
0.186.0. Holochart imports 53 Three.js names directly for the renderer and render targets,
scene and cameras, geometry and instancing buffers, textures, basic and shader materials,
and vector, matrix and quaternion math. `WebGLRenderer` itself keeps the light and shadow
systems, physical shader sources, PMREM, state and texture caches. An isolated renderer-only
IIFE was 128.21 kB gzipped. Adding the 53 direct imports brought it to 131.55 kB.

The classic 3D add-on supplies ambient, directional and hemisphere lights, directional
light shadows and seven mesh materials. Their base classes and renderer state come from
the main script. Bundle checks verify that the moved constructors are absent from the 2D
script, and the browser checks exercise native materials and clipped shadows across both
scripts. Contact shadows and ambient occlusion fetch a 3.49 kB presentation companion once
when a chart enables them.

With level-9 gzip on Node 22, the 2D script fell from 707,405 to 706,521 bytes and the 3D
add-on fell from 120,858 to 120,257 bytes. The 2D Brotli copy fell from 564,054 to 562,906 bytes.
Enabling presentation effects adds one request and brings the combined download to 830,269
gzip bytes, 2,006 more than the former two-script path. The main and 3D budget limits stay
at 712.5 and 121 kB. PL-B5 can compare a minimal WebGL2 implementation with the measured
renderer-only footprint of the current build.

Scoped verification passed 4,696 unit tests. The Node 22 build passed all 128 size gates
and 37 public API reports. Chromium passed 116 bundle checks with one native clipboard
skip, 48 focused interactions and ten visual comparisons. Firefox and WebKit each passed
all ten classic 3D checks. The inline browser
bundle rendered and exported an effects chart with no external asset requests. All 18
installed-package checks passed, and all 19 tarballs passed package lint.

### PL-B5 — Spike: a 2D renderer without three.js · P1 · L (spike M)

- [ ] Two weeks: draw scatter (markers and lines), bars and axes with a minimal WebGL2 layer
      that uses the existing GLSL (`render/src/**/*.glsl.ts`), and measure bytes, start-up time
      and visual differences against today.
- [ ] Write up the result as an ADR: go or no-go, what it would cost to migrate every 2D
      primitive, and how 3D keeps three.js.

**Status (2026-12-13).** PL-B4 measured the current renderer-only bundle at 128.21 kB gzipped.
The two-week spike awaits the owner decision above.

---

## Track C: less work before the first frame

### PL-C1 — Shader programs: compile fewer, compile in parallel · P0 · M · 🟡 Count and regression gate verified (2026-12-13)

The three.js block is the largest in the profile. Part of it is SwiftShader, but compiling and
linking shaders also costs real time on real GPUs.

- [x] Count the programs compiled for each PL-M1 chart.
- [ ] Remove variants that differ only in defines that could be uniforms.
- [ ] Use `KHR_parallel_shader_compile` (three.js `compileAsync`), and start compiling the
      programs a figure needs as soon as its trace types are known, before data is processed.
- [x] A test that fails when a basic 2D chart compiles more programs than the recorded count.

Local status (2026-12-13). PL-M1 reports WebGL program links on the chart's context through
the first measured frame. Three first visits per fixture in Chromium with SwiftShader
recorded line **3**, bar **2**, pie **3**, heatmap **3** and scatter **3** in both script and
ESM delivery. The classic fixtures matched on the Radeon RX 9070 XT. The line chart gate
passed in Chromium, Firefox and WebKit.

The one-program line color prototype matched both solid and gradient renders at 1 million
segments. On the RX 9070 XT, the median GPU draw for solid lines rose from 1.14 to 1.50 ms
over 15 samples per mode. The separate solid program stays. Starting `compileAsync`
before populating one line reused its compiled program at draw. Over eight runs per mode,
the median from preparation through GPU completion was 15.8 ms versus 5.5 ms for 50
points and 192.4 ms versus 177.1 ms at 1 million segments. Early compilation remains open
for a case with a measured first-frame win.

### PL-C2 — Labels without glyph generation on the first frame · P0 · M · 🟡 Worker pilots measured (2026-12-13)

The startup profile attributed 157 ms to distance-field glyph generation. The current
adapter uses the CPU atlas from ADR-005 and generates its glyphs in time-sliced main-thread
work. Troika typesets in a worker by default.

- [ ] Draw the first frame's axis labels, tick labels and titles as DOM or Canvas 2D text, and
      switch to SDF text only where it is needed: 3D scenes, rotated text in WebGL layers,
      export parity. This amends ADR-005 (SDF text with a DOM mirror), so it needs an ADR.
- [ ] Or move SDF generation to the text worker, with the first frame's glyphs prepared while
      the script runs.
- [ ] Exports and the screen must still match (V2-D4).

**Worker pilots (2026-12-13).** The classic line, bar, pie, heatmap and scatter pages
used the same font, glyph generator and atlas in each variant. Pinned Chromium on the
RX 9070 XT compared cold contexts in alternating order. Troika's dedicated glyph path
grew from one to five workers and made four of five fixtures slower in the first pass
with five samples per fixture and mode.

A second pass with seven samples per fixture and mode used the existing typesetting
worker for both jobs. The line's median first frame improved from 733 to 512 ms. Bar and
pie were close to the baseline, while heatmap went from 536 to 644 ms and scatter from
504 to 652 ms. In a five-sample SwiftShader pass, the shared worker improved pie from
727 to 573 ms and slowed heatmap from 613 to 762 ms. Both worker prototypes matched the
baseline screenshots on the GPU and the screenshots and PNG exports under SwiftShader.
The local host was under load throughout. The default worker strategy remains open for
a repeatable first-frame gain. A different first-frame text renderer still needs an ADR.

### PL-C3 — Accessibility work after first paint, without losing it · P0 · S · ✅ Verified locally (2026-12-13)

The description and the accessibility add-on run before `ready` (112 ms in the profile, plus a
request).

- [x] Build the description and load `holochart-a11y` in idle time after the first complete frame, at the
      latest one second after it. Do it at once when focus enters the chart or when the page
      asks for it.
- [x] The poster's alternative text (PL-P1) covers the gap. Without a poster, the container's
      `aria-label` gives the title and trace types at once. The early name is implemented. The
      poster's accessible name is available before registration in the Chromium handoff fixture.
- [x] Axe and the screen-reader tests must still pass. The classic and ESM accessibility bundle
      tests passed. All 47 interaction cases passed, with three sandbox navigation failures
      passing on a same-source retry. The focused unit tests cover the idle deadline, immediate
      focus and teardown.

PL-M1 confirmed no startup accessibility request across all five classic-script fixtures and
one fewer chunk per ESM fixture. The ledger now enforces the lower counts. The classic bundle
measured 712,144 bytes with level-9 gzip, inside its unchanged 712,500-byte budget.

### PL-C4 — Build-time defaults and caches · P1 · S · 🟡 Default allocations reduced (2026-12-13)

- [ ] Generate frozen template data at build time if further profiling shows a recurring cost.
- [x] Cache parsed colors. Core already has bounded caches for canonical strings and RGBA values.
- [ ] Cache resolved defaults if a measured gain justifies the invalidation and copy costs for
      registered templates, palettes and mutable figure attributes.
- [x] Audit startup allocations and remove avoidable work during default resolution.

**Startup replay (2026-12-13).** Three cold Chromium profiles each for line, bar and heatmap,
in both classic and ESM delivery, attributed 5.5–26.4 ms to JavaScript garbage collection.
Classic source maps attributed at most 1.5 ms to the default template in `core/src/templates/builtin.ts`
and 0.7 ms to the Plotly compatibility presets in `themes/src/plotly.ts`. The older template
and garbage-collection timings did not recur. The glyph SDF generator was the largest sampled
JavaScript allocator across the three classic fixtures.

Default resolution now walks schema keys without allocating entry pairs and builds nested paths
only for overrides. A wider pilot also skipped empty item bookkeeping, but exceeded the map
and partial scatter bundle budgets. In 18 interleaved Node batches the values and property order
serialized identically, including a named template item and nested font overrides. Median
main-thread CPU per batch of 375 resolutions was 234 ms on the baseline and 235 ms on the
smaller implementation. In three paired classic visits per figure, median sampled allocations
in the defaults container fell from 730 to 123 KiB for line, 755 to 97 KiB for bar and 693 to
92 KiB for heatmap. Each screenshot matched pixel for pixel. First-draw medians moved in both
directions. Scoped verification passed 5,850 unit tests, with 168 defaults tests and five
visual checks rerun on the final implementation. All 36 API reports and 124 size gates passed.

### PL-C5 — Workers and `blob:` URLs only when needed · P1 · S · ✅ Verified locally (2026-12-13)

- [x] Account for the 14 worker blobs and create worker and font blobs on first use. Charts on
      the same page share one text worker.
- [x] Under `worker: 'auto'`, start the calc worker when a chart first crosses its worker threshold.

Three Chromium first visits each for line, bar, pie, heatmap and scatter in both classic and ESM
delivery matched the worker request ledger. The first label creates Troika's empty support probe
and one shared text worker. Inside that worker, `importScripts` reads eleven initializers for the
font parser, font resolver, typesetter and their dependencies, plus one transfer function. ESM
uses one additional font blob, read by both the CSS font loader and the worker. None of the 30
visits loaded a calc worker.

Packaged regression checks passed in Chromium, Firefox and Playwright WebKit. Importing the ESM
bundle and drawing a chart without labels loaded no font chunks or workers. Drawing text loaded the
two requested faces, and a second chart reused the same worker. The classic scatter fixture drew
99,999 points in automatic mode before starting its first calc worker at 100,000 points. The
existing CPU picking checks passed with workers allowed and blocked.
Scoped verification passed all 17 tests. The full Chromium bundle suite passed 114 tests
with the existing native clipboard skip.

### PL-C6 — Compile hints and code caching · P2 · S

- [ ] Try V8's explicit compile hints (a magic comment that marks a file's functions for eager
      compilation) on the core script, and measure the first visit's parse-and-run time against
      today's 121 ms.
- [ ] Check that the script keeps V8's code cache across releases on the CDN paths the docs
      recommend.

---

## Track R (epic): smaller modules that are easy to import · P0 · XL

**Goal:** a page that draws one chart type loads only that chart type's code, and the import
for it is the obvious one.

**Why:** the one obvious import, `@mk7s/holochart`, gives every 2D family (520 kB gzip, plus
three.js). The small path (163 kB gzip, plus three.js) needs `createChart` and `register` from
`@mk7s/holochart-runtime` and `scatter` from `@mk7s/holochart-traces-basic`. It depends on
knowing the package layout, and the docs don't lead with it. Inside the packages, one family
package holds many charts: `traces-basic` has scatter, bar, pie, table, density and more in
181 kB. The script-tag build can't split at all today (PL-B1). Track B depends on this epic,
and so do the framework wrappers, `<holo-chart>` and the Python widget.

**Principles:**

- One module per trace type, one per component, one per subplot kind. Each owns its
  attributes, defaults, calc, drawing, hover and accessibility text.
- Importing a module registers it, or returns a plugin to pass to `register`. Only one of the
  two, documented and tested.
- Code shared by two families sits in a shared module, never in one family that the other
  imports.
- Every public entry has a size row and a test that proves it contains only what it should.

### PL-R1 — Map the modules and enforce the boundaries · P0 · M

- [ ] Generate a dependency graph of every package's modules, and check it into the docs as a
      diagram, regenerated in CI.
- [ ] Lint rules: no imports from one trace family into another, no barrel files that re-export
      heavy modules, no side effects at import except registration modules listed in
      `sideEffects`.
- [ ] A bundle test per entry, like the add-on build check that each add-on contains only its
      own modules: the scatter entry contains no bar, pie or table code.

### PL-R2 — One import per chart type · P0 · L

- [ ] Subpaths on `@mk7s/holochart`: `/scatter`, `/bar`, `/pie`, `/heatmap`, `/box`,
      `/histogram`, `/candlestick`, `/treemap`, … for every registered trace type, plus `/core`
      (`createChart` with no traces) and `/all` (today's entry).
- [ ] Generate the subpaths, their `exports` entries, API reports and size rows from the trace
      registry, so a new trace type gets them automatically (the trace scaffold in `tools/`
      writes the registration).
- [ ] `import { createChart } from '@mk7s/holochart/core'; import '@mk7s/holochart/scatter'`
      draws a scatter. The types narrow the figure to the registered trace types where
      TypeScript allows it.

Acceptance: a line chart through `/core` and `/scatter` is ≤ 175 kB gzip initial plus three.js,
and its entry test proves it contains no other trace family.

### PL-R3 — Split the family packages into per-trace modules · P0 · L

- [ ] `traces-basic`, `traces-stats`, `traces-hier`, `traces-sci` and `traces-finance`: one
      directory per trace type, with shared helpers moved to `shared/`. The package indexes
      keep their current exports.
- [ ] Code that two traces share and that is large (binning, colorscales, text placement)
      becomes its own module, loaded by the traces that need it.
- [ ] No public API changes; the API reports show only new exports.

### PL-R4 — Components loaded when the figure uses them · P1 · M

- [ ] Legend, colorbar, modebar, range slider, range selector, sliders, update menus,
      annotations, shapes and images: each its own module, loaded when the figure has one. The
      controls are already lazy in ESM; do the same for the rest.
- [ ] A chart with no legend and `displayModeBar: false` loads neither.

**Bundle headroom (2026-12-13).** The [V2-E13 prototype](backlogv2.md#v2-e13--layout-axis-legend-and-colorbar-parity--p1--l)
for minor-tick labels is 342 bytes over the Basic ESM limit and 344 bytes over the classic limit.
Measure both startup entries when moving chart components to on-demand loading.

**Colorbars (2026-12-13).** ESM and the classic script load the drawing view when a figure
first displays a colorbar. Margin layout still measures the colorbar before the first draw.
An offline notebook embeds the view, and the headless renderer serves it locally. The Basic ESM
startup entry fell from 256,971 to 256,866 bytes gzipped. The classic script fell from 712,493 to
712,427 bytes gzipped. The views measure 655 bytes in a Basic app and 1,820 bytes in the classic
build. In the Brotli page-load fixture, the line chart transferred 41 fewer ESM script bytes
and 193 more classic script bytes. The heatmap made one additional request for its colorbar in
each delivery mode. The colorbar split leaves the minor-tick label prototype over both
startup limits.

Chromium, Firefox and WebKit verified first-use loading for both builds. The full Chromium
bundle suite passed 126 checks and skipped the opt-in clipboard case. The colorbar gallery
passed 129 visual checks across the first run and replays, with nine fixture skips. The
startup request gate passed all ten desktop first-visit cases. The ESM scatter timing was
60 ms slower and stayed below the 10% threshold. Scoped verification passed 266 tests,
including the request and sharing checks. Python passed 55 tests with five skips. All 132
size gates and 37 API reports passed. The Chromium interaction run passed 728 checks and
skipped two. All six first-run failures passed in isolated replays.

**Legends (2026-12-13).** The legend view loads when a figure shows a legend. Synchronous
layout measures its margins, and the view keeps per-item keyboard actions and scrolling.
The classic script fell from 712,427 to 707,285 bytes gzipped, and Basic ESM fell from
256,866 to 254,373 bytes. The views cost 9,180 bytes in the classic build and 3,645 bytes
in a Basic app. The Brotli line fixture transfers 3,961 fewer bytes in classic and 1,499
fewer in ESM. Pie uses one extra request in each build. Its Vite test verifies that the
PDF exporter stays off the startup path. The measurements free enough room to retry the
[V2-E13 minor-tick label prototype](backlogv2.md#v2-e13--layout-axis-legend-and-colorbar-parity--p1--l).

The request gate passed all ten desktop first visits. The paired comparison exceeded the
desktop timing thresholds in six cases. An identical-build control also exceeded the
thresholds in three classic cases by 84–169 ms. The timing gate still needs the reference
runner.

Chromium, Firefox and WebKit passed the Vite pie startup test and verified first-use
loading in both builds. Chromium passed 158 gallery visual checks with ten fixture skips.
The bundle inventory passed 129 checks after the Plotly alias PNG comparison passed on
replay. The opt-in clipboard case was skipped. Chromium interaction passed 734 checks
with two skips after replaying a graph-worker browser setup timeout. `pnpm verify` passed
all 322 scoped unit tests. All 134 size gates and 37 API reports passed. Python passed
55 tests with five skips. Modebar and the remaining components are open.

The config usage check also passes after its edit-control checks were updated to follow
the legend and colorbar readers into their view modules.

### PL-R5 — Keep validation and Plotly compatibility off the drawing path · P1 · M

- [ ] Split `core` so that drawing a valid figure doesn't load the full layout schema,
      validation messages or Plotly-compatibility coercions that the figure doesn't use.
- [ ] `@mk7s/holochart/validate` for the full validator. The CLI, the MCP server and dev mode
      load it; production drawing doesn't.

### PL-R6 — Automatic loading: small import, any figure · P0 · M

- [ ] `@mk7s/holochart/auto`: `createChart` reads the figure's trace types, components and
      subplot kinds, imports the modules it is missing, then draws. A bundler turns each into a
      chunk. The script tag does the same through PL-B1.
- [ ] Figures from Plotly (the `plotly` subpath and the Python renderer) go through this path,
      so a Plotly figure loads only what it draws.
- [ ] `preload()` takes trace types, so a page or framework wrapper can start loading early.

### PL-R7 — Express and the Python widget per chart · P1 · M

- [ ] `hx.scatter` and the other express functions import only their own chart's modules.
      `express` is 85 kB of the script today.
- [ ] The Python widget (`packages/holochart-py`) loads its JavaScript per family through
      PL-R6, instead of one widget bundle with everything.

### PL-R8 — Migration and docs · P0 · S

- [ ] Every chart page in the docs leads with its own import, and the "everything" import is
      shown as the quick-start option with its size stated.
- [ ] A "Choosing an import" page: the size of each entry (generated from the size report), and
      when to use `/auto`, per-type imports or `/all`.
- [ ] `@mk7s/holochart` stays the everything-entry. A codemod rewrites imports from the
      internal packages to the new subpaths.

**Epic acceptance:**

- the docs' line-chart example loads ≤ 300 kB (Brotli, with three.js and the font);
- every trace type has its own import, size row and entry test;
- the script-tag line chart loads only the core script;
- the PL-M1 desktop first visit for a line chart is ≤ 250 ms on the reference machine.

---

## Order of work

**Queue review (2026-12-13).** PL-M1 still needs the hosted gate and PL-M2 needs the listed
physical devices. PL-P1 and PL-C3 have local first-paint evidence. PL-P2's live element is
verified and waits on PL-R6 and PL-B1 to defer the chart bundle itself. PL-B2 has local
font transfer and subset measurements. PL-R1 and PL-R2 are in progress on the separate
`track-r` checkout and await integration. PL-C1, PL-C4 and PL-C5 can proceed against the
local benchmark.

1. **Measure:** PL-M1 and PL-M2, so every later item has a number to move.
2. **Quick wins, in days each:** PL-C3 (accessibility after first paint), PL-B2 (one font
   fetch, smaller font), PL-C4 (build-time template) and PL-C5 (lazy workers). They remove a
   request, a font wait and several of the larger blocks in the profile. PL-M1 measures what
   they actually save.
3. **Instant at first paint:** PL-P1 and PL-P2 (posters, `<holo-chart>`), then PL-P3.
4. **The epic:** PL-R1 and PL-R2 first, then PL-R3, PL-R6 and PL-B1 together. PL-R4, PL-R5 and
   PL-R7 follow.
5. **Renderer:** PL-C1 and PL-C2 alongside the epic, then PL-B4 and the PL-B5 spike, and decide
   on three.js with that data.

## Not in this backlog

- Large-data first draw (heatmap 4096², 10M points): `backlogv2.md` V2-C2 and `backlogv3.md`
  V3-S1.
- Rendering off the main thread: `backlogv3.md` V3-S5.
- WebGPU: `backlogv2.md` V2-C10.
