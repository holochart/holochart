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

**Status update (2026-12-08):** Re-ran the desktop first-visit line case for both deliveries on
the committed integration baseline and the PL-C4 defaults change, five samples per case.
Both patched cases passed the regression budget and matched the startup request ledger.
The inspected hosted integration run (48167618213, `c6043aca`) did not include the page-load
job, so it does not close hosted verification.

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
[release runbook](docs/perf/page-load-release.md) records the collection protocol and required
device and network metadata. No physical Android was attached, and an integrated GPU in the
available desktop does not establish the laptop result. Both physical-device rows remain open.

**Status update (2026-12-08):** ADB reported no attached devices during the performance pass.
The new SwiftShader runs are regression evidence only. The phone on real 4G and the laptop
with an integrated GPU still need dated captures.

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

**Status update (2026-12-08):** A successful `docs build` on hosted run 48167618213 did not
produce a Web Vitals artifact. It is not evidence for this story's new audit job. The existing
local audits and the pending PL-M2 device numbers are still the status of record.

---

## Track P: paint before JavaScript

### PL-P1 — Posters: a picture of the chart that the live chart replaces · P0 · M · 🟡 Slow 4G handoff verified across all fixtures, SVG parity open (2026-12-08)

When the page has a picture of the chart, the chart is visible at first paint. The live chart
takes over when it is ready, at the same position and size.

- [x] A poster option on the container: an image or inline SVG shown until the
      first frame, then removed. Same box, so CLS stays 0. Cross-fade only if
      `prefers-reduced-motion` allows it.
- [x] `holochart render --poster` (`packages/export`) writes the poster as SVG when the figure
      is 2D and SVG export supports it (V2-D1), otherwise as AVIF or WebP at 1× and 2×.
- [x] The poster carries the chart's description as alternative text, so a screen reader has it
      before the script loads.
- [ ] A visual test: the poster and the first live frame match within the visual-test
      tolerance for the gallery's 2D examples.

Acceptance: on the PL-M1 pages with a poster, the chart is visible at first paint on Slow 4G,
and swapping in the live chart causes no layout shift.

**Status (2026-12-08):** A direct child `img`, `picture` or inline `svg` marked with
`data-holochart-poster` keeps its accessible name until the first complete live frame. The poster
survives rejected and paused draws. Reduced motion swaps immediately. A headless CLI check
produced a vector line-chart SVG and 320 × 240 / 640 × 480 WebP assets for a 3D chart, both with
an accessible HTML fragment.

Three simulated Slow 4G cold visits per PL-M1 delivery turned the line poster into a live
chart with CLS 0. Chromium's poster Element Timing median was 1,104 ms for the script tag and
3,496 ms for the ESM page, versus 4,473 ms and 4,317 ms for the live frame. Poster timing was
within 8–32 ms of each page's first contentful paint. The first-paint check covers the line
fixture, not the other four benchmark figures.

An unlabelled line fixture matches the first live frame within the regular visual thresholds.
A second line fixture with tick labels and a title missed the strict thresholds: 257 of
256,000 differing pixels, with 86 in the worst 32 px window (limit 16). The title and labels
still need a closer match between SVG text and the live SDF text. Keep the gallery-wide
visual acceptance item open.

The classic build gained 537 gzip bytes from poster support, to 713,727 bytes. It was already
over the unchanged 712,500-byte cap before this story. The benchmark still has separate
byte-reduction work under Track B.

**Visual follow-up (2026-12-08):** Requesting subpixel rendering for editable SVG text reduced
the labelled line probe from 257 to 179 differing pixels and its worst 32 px window from 86 to 50. The limit is still 16. In a six-example gallery sample, the scatter SVG passed both
thresholds. The line, bar, pie and radar SVGs passed their whole-image limits but missed the
local limit. Opacity and alpha-filter probes did not bring the labels into tolerance.
Lossless WebP fixed the sampled heatmap exactly, reducing 343 differing pixels to zero without
removing any labels or loosening the threshold. Gallery-wide SVG parity remains open.

**First-paint follow-up (2026-12-08):** `pnpm bench:load:posters` now rehearses all five PL-M1
figures on both deliveries with the actual CLI output and an early image preload. On Chromium
153 with simulated Slow 4G and 4× CPU slowdown, all 30 cold runs recorded first content before
chart construction, a visible poster before the live frame, a successful swap and CLS 0.
Element Timing put the poster 1.21–3.84 s ahead of the interactive frame. Median line-chart
poster paint was 1.10 s for the script tag and 2.02 s for ESM. The ESM scatter poster took
3.68 s, so its first paint is still far from instant. A compositor capture of the heatmap
showed the actual bitmap before chart construction. These are lab checks, not device numbers.
The latest classic script measured 713,790 gzip bytes, with the existing cap still open.

### PL-P2 — `<holo-chart>`: a custom element with lazy start-up · P0 · M · 🟡 Element and lazy delivery verified, Track R integration pending (2026-12-08)

- [x] A custom element that takes the figure inline (`<script type="application/json">`) or by
      URL, shows its poster, and starts the live chart when it scrolls near the viewport or the
      user interacts with it (`loading="lazy" | "eager" | "interaction"`).
- [ ] It loads the chart code only when needed: through Track R's automatic loading for ESM, or
      next to the script for the script tag.
- [x] It works when rendered on the server: no `window` access when imported, and the poster
      markup can be produced at build time.
- [x] Builds on `config.offscreen` and the `IntersectionObserver` in `RenderRoot`
      (`backlogv3.md` V3-S4), which already release charts out of view.

**Status (2026-12-08):** The [performance guide](apps/docs/guides/performance.md#start-a-chart-only-when-it-is-needed)
covers the ESM `@mk7s/holochart/element` entry and the opt-in classic bootstrap. The classic
bootstrap is 2,211 bytes Brotli and requests the sibling runtime and 3D or geo add-ons only
when activated. The packed ESM entry is 2,643 bytes Brotli and a test app fetched no live chart
chunks before interaction. After activation, it imports today's full ESM base and only the
optional packs the figure declares. The loader hook is available, but the smaller
`@mk7s/holochart/auto`/per-trace path from PL-R6 does not exist yet. Keep that integration open.

All six browser cases passed in Chromium and Firefox. They cover server import, the poster
with JavaScript disabled, near-viewport loading, keyboard loading, an eager element registered
in the document head, and the ESM network boundary. The near-viewport case also confirmed that
the live renderer pauses when scrolled away under `offscreen: 'release'` and is destroyed on
removal. WebKit could not start on this host because the Playwright build needs older shared
libraries. The local npm archive's exports, type declarations, compressed artifacts, and
server import were verified. Strict publint and ESM type resolution passed.

### PL-P3 — Posters wherever the figure is known ahead of time · P1 · M · 🟡 Local delivery verified, hosted notebook check open (2026-12-08)

- [ ] Python: the renderer's notebook and HTML output include a poster when the export renderer
      is available. Static notebook output (nbviewer, GitHub) shows it even when the widget
      can't run.
- [x] Share links and the embed page: reuse the preview images from V4-L5 as posters.
- [x] Docs: every live example has a build-time poster. The docs build already creates posters
      for some demos.
- [x] The MCP server's render tool returns the poster markup with the image.

**Status (2026-12-08):** The direct widget and Plotly renderer now add PNG output by default
when the native exporter is available. A real kernel saved both kinds of chart and nbconvert
showed each PNG without widget state, including with HTML sanitization enabled. Raw HTML output
does not take priority over PNG, because the sanitizer can discard inline poster markup. A
notebook with saved widget state can still prefer the widget, so the Python guide documents
the static export priority and a PNG-only publishing path. GitHub and hosted nbviewer were
not tested with the new build. Leave that verification open.

The two-origin sharing smoke test reused the published PNG on the short link and embed with
JavaScript or WebGL2 disabled, and held the same image and plot size in the full viewer until
the live frame signalled readiness. No sharing deployment was made.

The docs gallery check found 591 distinct live Markdown example IDs. It verified 583 existing
gallery thumbnails and eight newly captured docs-only posters for examples excluded from the
gallery. CI now checks for uncovered literal examples. Gallery dialog and detail examples use
the thumbnails from the checked gallery manifest. Chromium loaded both poster kinds from
prerendered docs with JavaScript disabled. The full build process stopped during prerendering,
so the local production build is not recorded as a clean pass.

The MCP render tool returns `structuredContent.posterHtml` alongside its PNG. A real in-memory
MCP call through the native renderer confirmed the markup embeds the same image bytes with the
renderer’s accessible description and display dimensions.

---

## Track B: ship fewer bytes

### PL-B1 — A small default script; chart families loaded on demand · P0 · L · 🟡 Split verified, 70% transfer target open (2026-12-08)

- [x] Split `holochart.iife.min.js` into a core script (runtime, render, components, themes,
      three.js and the basic traces) and one add-on per family (`stats`, `hier`, `sci`,
      `finance`, `express`). They are built with the add-on plugin in
      `scripts/build/iife-split.ts`, which checks that each add-on contains only its own code.
- [x] `createChart` looks at the figure's trace types, loads the add-ons it needs from next to
      the script (`companion()` in the classic feature loader), and draws when they arrive.
      `Holochart.preload(['heatmap'])` lets a page request them early.
- [x] Keep `holochart-all.iife.min.js` as a single self-contained file. The headless exporter
      and the inlined MCP App view keep using it.
- [x] Size rows for the core script and each add-on, with ledger entries. The core script's
      budget is set from the measurement, not raised from 712.5 kB.

Acceptance: a line chart page loads at most two scripts (core, plus none or one add-on) and
transfers ≤ 70% of today's bytes, measured by PL-M1.

**Status (2026-12-08):** The classic line fixture used one network script, before and after the
family split. In five cold Chromium runs per build it transferred 619,686 → 489,046 bytes
(−21.1%). The 489,046-byte total included a 52,387-byte regular font response.
PL-B2 then replaced that request with the embedded subset. Five subsequent cold line runs
all used one network script and transferred **447,203 bytes** (−27.8% versus the original
619,686 bytes). That remains **13,423 bytes above** the 433,780-byte acceptance target.
The core remains under its 550 kB gzip limit.

The default gzip sidecar fell from 713,790 to 537,796 bytes (−24.7%) and now has a 550 kB cap.
Each family has its own measured budget and dependency boundary. Scientific traces fetch the
statistics companion first because they share the grid and contour code. Chromium verified
that `preload()` deduplicates those fetches and chart updates load missing families, including
with a custom registry. The startup request ledger passed for the line and heatmap fixtures.
The three family delivery checks also passed in Firefox.

The exporter and MCP App now load a single all-in-one script with embedded fonts, workers
and geo data. The Chromium bundle suite covered raster, PDF and PowerPoint export, 3D,
geo and accessibility. An inline MCP App smoke also drew a statistics chart under a CSP
that allowed no network assets. A local npm pack contained all six new scripts. The written
gzip sidecars passed all seven new or tightened limits. The workspace-wide size command still
stops at the pre-existing C9 error for the missing `traces-map` package row. No release or
production deployment was made.

### PL-B2 — The default font: smaller, one fetch, not blocking · P0 · S · 🟢 Verified locally (2026-12-08)

- [x] Fetch the shipped font once, and share the bytes between the CSS `FontFace` used for text
      measurement and the text worker. Restrictive policies retain the direct HTTP fallback.
- [x] Ship WOFF2 where the text engine can read it, or decompress WOFF2 in the worker. Otherwise
      ship a Latin subset (digits, punctuation, ASCII letters) that is small enough to inline,
      and load the full face only when a label needs a glyph outside the subset.
- [x] Combined with decision 5: the first frame doesn't wait on a font download.

Acceptance: the font adds ≤ 15 kB to the first visit, and `ready` doesn't wait on a network
request for it.

**Status (2026-12-08):** WOFF2 alone measured over 52 kB for the full regular face, so the
build uses a Latin subset instead. The embedded regular face covers 108 characters, including
ASCII and common chart punctuation such as the Unicode minus. The font generator checks coverage,
advance widths and side bearings against the full font. Its data URL is 9,431 bytes Brotli at
quality 11. The classic build embeds it in the core. ESM includes it in the existing text
runtime chunk, which the browser doesn't request until the first text draw. That chunk grows
by 11,086 bytes gzip, replacing the separate 86,910-byte gzip full-font chunk for regular Latin
charts. Other styles and extended glyphs use their matching on-demand faces.

Five cold desktop Chromium runs per case made no separate font request on all five benchmark
figures in both deliveries. The classic line and bar each transferred 447,203 bytes and the
ESM line and bar each transferred 570,658 bytes in total. The startup request gate passed
after the ledger dropped the retired requests. The classic package's gzip sidecar is 549,992
bytes against its unchanged 550,000-byte cap.

Chromium and Firefox confirmed that holding the extended face in flight doesn't hold the
chart's frame. Regular labels draw first, and the extended label redraws after one full-face
request. Classic tests also covered restrictive CSP, which can require the hosted subset
instead of the embedded path. Existing image export still waits for the needed fonts.
The offline all-in-one script keeps all four full faces embedded. A local package archive
contained all four subsets, the full faces, and the font license and manifest.

### PL-B3 — Serve it well: compression, preload, CDN guidance · P1 · S · 🟡 Local startup caching verified, release and live checks open (2026-12-09)

- [ ] Publish `.br` and `.gz` files next to every script in `dist/`, for servers that serve
      precompressed files.
- [x] A docs section on loading: `defer`, `<link rel="preload">` for the script and font,
      `preconnect` to the CDN, and which jsDelivr and unpkg URLs serve Brotli.
- [ ] Check that every file loaded at start-up has immutable caching headers on the docs host
      and the share service.

**Status (2026-12-08):** The build emits Brotli and gzip sidecars for every JavaScript file in
`dist/`. The local `pnpm pack` archive contained 30 scripts and all 60 sidecars. Each decoded
byte-for-byte to the corresponding original script, and adding compression did not change any
script's checksum. The current local archive after PL-B1 and PL-B2 contains 38 scripts and
76 sidecars, all decoded and checked. This archive has not been published. The [installation guide](apps/docs/getting-started/installation.md#load-the-chart-without-blocking-html)
shows `defer`, script and font hints, and self-hosted negotiation. The public pinned alpha.0
script and regular font returned Brotli on jsDelivr and gzip on unpkg when Brotli was preferred.

A fresh Chromium load of the live line example rendered a chart. Of 66 successful
non-document responses, 55 were immutable, including the hashed app assets. The stable logo,
icon stylesheet and thumbnails revalidated, and the third-party analytics beacon was not
immutable. The public share viewer and its embed script returned 404, so they cannot yet be
verified in production. A local Pages stage now uses the same cache rules as the production
build. It rendered a synthetic chart with 15 immutable hashed responses and four revalidating
viewer asset responses before this follow-up.

The staged viewer now uses one content-addressed directory for its frame script, renderer,
fonts and companion files. Browsers do not fetch the version pointer during startup. The
sharing host now inlines its bootstrap with an exact CSP hash, removing a script request.
The stable bridge URL still revalidates for older sharing origins. The docs logo and generated
icon stylesheet are also content-addressed.

In the two-origin Chromium smoke, the frame, core and accessibility scripts all came from the
same version and had one-year immutable headers. The staged Playground loaded 20 distinct
startup subresources, all immutable. The tests also passed image fallback, live draw, export
and deletion checks. The full docs build staged 18,741 Pages files without uploading.
Chromium then drew the full-build line page and Playground locally. The Playground had
37 of 37 immutable first-party startup subresources, and the line page had 53 of 61.
All eight remaining line-page subresources were unversioned gallery thumbnails.

**Status update (2026-12-09):** Gallery thumbnails and posters now have content-versioned
URLs in both Vue and Markdown. The full docs build verified byte-identical files at all 899
legacy and versioned paths. The Pages preview staged 19,640 files against the 20,000-file
limit, without uploading. In local Chromium, all 60 line-chart, 35 Playground and 38 3D
directory first-party startup subresources had immutable headers. The line and Playground
charts drew, and the full-build static sharing smoke passed.

Public HEAD requests to `/holochart/v/` and the renderer version pointer still returned 404.
Recheck the first-party request ledger on the deployed docs and a published share after
rollout. Third-party requests fall outside our cache rules. Share records, previews and
dynamic HTML remain non-immutable so revocation still takes effect.

### PL-B4 — Use less of three.js in 2D · P1 · M · 🟡 Renderer attribution verified (2026-12-09)

three.js is 553 kB minified in the script. `WebGLRenderer` pulls in the full material, light,
shadow and texture system, even for 2D charts that draw instanced quads and lines.

- [x] List which three.js modules the 2D path uses, and which come in only through
      `WebGLRenderer`'s imports.
- [ ] Move 3D-only imports (lights, shadows, presentation effects, `MeshStandardMaterial`) behind
      the 3D add-on, and add a check that the 2D core script does not contain them.
- [ ] Measure the result and report it as input to PL-B5.

**Status (2026-12-09):** Run `node tools/bench/src/classic-three-attribution.ts` on the built
classic script to inventory direct imports and estimate minified byte attribution from its
source map. On the PL-B1/PL-B2 build, three.js accounts for about 566 kB of 1,731 kB
minified. The map attributes 361 kB to `three.module.js` and 205 kB to `three.core.js`.
The renderer root directly imports `WebGLRenderer`. Its retained implementation includes
the shader-chunk dictionary (157 kB), texture handling (29 kB), shadow maps (6.5 kB),
and light handling (6.1 kB). Those blocks are not direct Holochart imports.

In the same map, `AmbientLight`, `DirectionalLight`, `HemisphereLight`, `Data3DTexture`,
`ShadowMaterial`, and the standard and physical materials are direct imports only from the
classic add-on bridge. A separate Rolldown probe with the renderer and the same named imports
removed 14 candidate bridge exports. That three-only bundle dropped 15,242 bytes minified but
just 1,774 bytes Brotli. Some candidates, such as `PMREMGenerator`, also have an internal
renderer path. The probe did not change the shipped bundle or test add-on compatibility.
This points to the renderer itself, rather than bridge exports alone, for the larger PL-B5
savings. Moving the add-on-only imports and verifying the actual result remain open.

### PL-B5 — Spike: a 2D renderer without three.js · P1 · L (spike M)

- [ ] Two weeks: draw scatter (markers and lines), bars and axes with a minimal WebGL2 layer
      that uses the existing GLSL (`render/src/**/*.glsl.ts`), and measure bytes, start-up time
      and visual differences against today.
- [ ] Write up the result as an ADR: go or no-go, what it would cost to migrate every 2D
      primitive, and how 3D keeps three.js.

---

## Track C: less work before the first frame

### PL-C1 — Shader programs: compile fewer, compile in parallel · P0 · M

The three.js block is the largest in the profile. Part of it is SwiftShader, but compiling and
linking shaders also costs real time on real GPUs.

- [ ] Count the programs compiled for each PL-M1 chart. Remove variants that differ only in
      defines that could be uniforms.
- [ ] Use `KHR_parallel_shader_compile` (three.js `compileAsync`), and start compiling the
      programs a figure needs as soon as its trace types are known, before data is processed.
- [ ] A test that fails when a basic 2D chart compiles more programs than the recorded count.

### PL-C2 — Labels without glyph generation on the first frame · P0 · M

`webgl-sdf-generator` builds distance-field glyphs on the main thread before any label can
draw (157 ms in the profile), after the font has downloaded.

- [ ] Draw the first frame's axis labels, tick labels and titles as DOM or Canvas 2D text, and
      switch to SDF text only where it is needed: 3D scenes, rotated text in WebGL layers,
      export parity. This amends ADR-005 (SDF text with a DOM mirror), so it needs an ADR.
- [ ] Or move SDF generation to the text worker, with the first frame's glyphs prepared while
      the script runs.
- [ ] Exports and the screen must still match (V2-D4).

### PL-C3 — Accessibility work after first paint, without losing it · P0 · S · 🟢 Verified locally (2026-12-08)

The description and the accessibility add-on run before `ready` (112 ms in the profile, plus a
request).

- [x] Build the description and load `holochart-a11y` in idle time after the first complete frame, at the
      latest one second after it. Do it at once when focus enters the chart or when the page
      asks for it.
- [x] The poster's alternative text (PL-P1) covers the gap. Without a poster, the container's
      `aria-label` gives the title and trace types at once.
- [x] Axe and the screen-reader tests must still pass. The classic and ESM accessibility bundle
      tests passed. All 47 interaction cases passed, with three sandbox navigation failures
      passing on a same-source retry. The focused unit tests cover the idle deadline, immediate
      focus and teardown.

PL-M1 confirmed no startup accessibility request across all five classic-script fixtures and
one fewer chunk per ESM fixture. The ledger now enforces the lower counts. At the time of that
standalone check, the classic bundle measured 712,144 bytes with level-9 gzip, inside its unchanged
712,500-byte budget.

**Status update (2026-12-08):** PL-P1 keeps the poster's alt text available before JavaScript
and while the chart starts, then swaps to the live accessible name without duplicating it
during the fade. The Chromium run passed three poster cases, four classic/ESM accessibility
cases, 12 accessibility-tree interaction cases and all 35 Axe cases. The PL-P1 gallery
visual comparison is separate and remains open.

### PL-C4 — Build-time defaults and caches · P1 · S · 🟡 Allocation audit and first reduction verified (2026-12-08)

- [ ] Build the default template (`themes/src/plotly.ts`, 32 ms in the profile) at build time,
      as frozen data, instead of at start-up.
- [ ] Cache parsed colors (`core/src/coerce/color.ts`) and resolved defaults that every chart
      repeats.
- [x] Audit start-up allocations for the 127 ms of garbage collection: arrays copied for
      defaults, strings built for keys.

**Status (2026-12-08):** Chromium heap sampling of three cold line-chart loads identified
`core/src/defaults/container.ts` among the largest attributed library allocation sources.
The defaults walker now avoids per-key entry tuples, dotted strings when there are no
overrides, and bookkeeping when both item inputs are empty. The two fixed layout key filters
are reused. Tests cover nested overrides, independent empty arrays, and named template items.
All 323 focused tests and the core type check passed. Six alternating Chromium heap samples
per build put the median sampled allocations attributed to the container walker at 274 → 130 kB.
This is a source-level allocation estimate, not retained memory. Five local loads per delivery
met the PL-M1 budget, with medians of 362 → 326 ms for the script tag and 309 → 285 ms for ESM.
These are software-rendered lab observations, not a measured speedup on hardware.

Parsed colors are already cached, and the registry's default template lookup already reuses its
registered object. Broader defaults caching is still open, and chart-specific mutable results
must not be shared. A generated, recursively frozen prototype matched all six full Plotly
templates but grew the gzipped classic script
from 712,930 to 714,246 bytes, so it was not shipped. The allocation patch measured 712,989
bytes, 59 above this checkout's baseline and still over the existing 712,500-byte budget.
No budget was raised. Build-time template data remains open.

### PL-C5 — Workers and `blob:` URLs only when needed · P1 · S · 🟢 Verified locally (2026-12-08)

- [x] Find the 14 `blob:` URLs created at start-up. Create worker and font blobs only when first
      used, and share one text worker per page.
- [x] Calc workers start on the first calc large enough to need them, not when the script runs.

**Status (2026-12-08):** The fourteen startup entries count requests, not fourteen resources
created while evaluating the main script. The classic page made two `createObjectURL` calls after
the first draw started. Troika uses those for a worker-support probe and the text worker, then
loads twelve modules inside that worker. The new bundled-browser test saw no worker, blob, or
font request after import alone. Two small histograms reused one text worker and never fetched
the stats calc client. At 100,000 points, `worker: 'auto'` fetched the client and started one
stats worker. The separate ESM font test verified on-demand face loading. Both tests passed in
Chromium SwiftShader. This verifies resource timing and reuse, not the single network transfer
or font byte budget tracked by PL-B2.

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

### PL-R1 — Map the modules and enforce the boundaries · P0 · M · 🟡 Graph and first gates verified (2026-12-09)

- [x] Generate a dependency graph of every package's modules, and check it into the docs as a
      diagram, regenerated in CI.
- [ ] Lint rules: no imports from one trace family into another, no barrel files that re-export
      heavy modules, no side effects at import except registration modules listed in
      `sideEffects`.
- [ ] A bundle test per entry, like the add-on build check that each add-on contains only its
      own modules: the scatter entry contains no bar, pie or table code.

**Status (2026-12-09):** The [dependency diagrams](docs/perf/module-dependencies.md) cover
1,395 production JS/TS source modules across 19 packages, with 6,187 import edges. The package
diagram distinguishes runtime, lazy and type-only links. The lint job regenerates both diagrams
in memory and rejects stale files. A separate migration ledger records 176 existing cross-family
edges. The check rejects new file-to-package edges and requires removing obsolete entries.
It does not remove existing coupling or check individual bindings on a grandfathered edge.

The source-condition bundle tests passed for the runtime alone and for scatter and bar
individually. They inspect all emitted chunks, including lazy ones, and reject sibling trace
code. The full barrel and import-side-effect rules and the checks for every public trace
entry are still open. PL-R3 removed the pie → bar and table → scatter edges and extended this
gate to 30 individual traces across the five families. The 176 existing cross-family edges
were re-keyed for moved files without adding any new cross-family dependency.

### PL-R2 — One import per chart type · P0 · L · 🟡 Selective entries verified, size target open (2026-12-09)

- [x] Subpaths on `@mk7s/holochart`: `/scatter`, `/bar`, `/pie`, `/heatmap`, `/box`,
      `/histogram`, `/candlestick`, `/treemap`, … for every registered trace type, plus `/core`
      (`createChart` with no traces) and `/all` (today's entry).
- [ ] Generate the subpaths, their `exports` entries, API reports and size rows from the trace
      registry, so a new trace type gets them automatically (the trace scaffold in `tools/`
      writes the registration).
- [x] `import { createChart } from '@mk7s/holochart/core'; import '@mk7s/holochart/scatter'`
      draws a scatter. The types narrow the figure to the registered trace types where
      TypeScript allows it.

Acceptance: a line chart through `/core` and `/scatter` is ≤ 175 kB gzip initial plus three.js,
and its entry test proves it contains no other trace family.

**Status (2026-12-09):** All 50 single-trace entries register exactly one trace in a
fresh runtime and add the required subplot component where necessary. `/core` registers
axes and the title but no traces. `/all` points to the existing full entry. The existing
`/graph` remains a family add-on for compatibility, and `/traces/graph` registers only the
graph trace. Chromium drew a line without bundling another trace family. Packed
declarations admitted scatter and rejected unregistered bar in both Bundler and Node16 modes.

The trace discovery pass generates wrappers, both export maps, and side-effect marks.
The same catalog supplies API reports and measured initial size rows. CI checks the
generated files. A standalone plugin created with the trace scaffold is not automatically
promoted into a workspace built-in; scaffold integration is still open.

The minified initial line app is **195,481 bytes gzip** without three.js, 20,481 bytes
over the 175,000-byte target. It includes working axes and a title. New per-entry caps
guard the measured baselines, not the acceptance target. The older whole-workspace size
gate still reports overages in decision-tree lazy code and the classic share and raster
companions. It now has the previously missing tile-map package row.

### PL-R3 — Split the family packages into per-trace modules · P0 · L · 🟢 Verified locally (2026-12-09)

- [x] `traces-basic`, `traces-stats`, `traces-hier`, `traces-sci` and `traces-finance`: one
      directory per trace type, with shared helpers moved to `shared/`. The package indexes
      keep their current exports.
- [x] Code that two traces share and that is large (binning, colorscales, text placement)
      becomes its own module, loaded by the traces that need it.
- [x] No public API changes. All 85 API reports are unchanged.

**Status (2026-12-09):** Split the shared text, binned grids and colorscales, distribution math,
contour views, hierarchy rectangles, polar helpers and price slots out of sibling trace
directories. The source-condition bundle tests cover all 30 trace types in the five families
and inspect initial and lazy chunks for sibling implementations. The published candlestick
and OHLC entries now load their own ESM views. The existing classic finance companion still
serves both views on demand. The classic hierarchy and stats builds use their inline drawing
adapters at the new paths.

The published `histogram2d` initial bundle briefly grew when its entry stopped borrowing a
chunk from the contour renderer. A private build chunk separates it from the stats barrel
without adding an export. With three.js excluded, the exact gzip fixtures went from
**176,962 to 176,835 bytes** for `histogram2d` and **218,201 to 211,813 bytes** for
`histogram2dcontour`. The same scatter fixture was **195,478 bytes**, still above PL-R2's
175,000-byte target.

The package build, all five trace-package type checks, 2,089 focused unit tests, 51 built
entry registration tests and 43 browser bundle checks passed. Eight Chromium
screenshots were byte-for-byte identical to the pre-change checkout on the same machine,
even though both checkouts differed from the stored CI baselines. No baseline was changed.
All 105 size fixtures were regenerated. The only budget failures are the existing decision
tree, classic share and classic raster rows. There are no new budget exceptions.

### PL-R4 — Components loaded when the figure uses them · P1 · M

- [ ] Legend, colorbar, modebar, range slider, range selector, sliders, update menus,
      annotations, shapes and images: each its own module, loaded when the figure has one. The
      controls are already lazy in ESM; do the same for the rest.
- [ ] A chart with no legend and `displayModeBar: false` loads neither.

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
