# Bundle size

Plan E21.1 and §5 ("Size tracking"). Budgets are checked in CI by the `bundle size` job.

## The default font's Latin subset (SPLIT-3, 2026-12-23)

The regular face for plain Latin labels (11.4 kB) now ships inside the text engine chunk and the script
build's core. Before its first label a page downloaded that face in full: an 86 kB chunk with a
bundler, a 134 kB file with the script tag. Bold and italic have subsets of the same kind, and the
four full faces serve text with other characters; all of them load on demand.

| Entry                   | Before    | After     | Budget |
| ----------------------- | --------- | --------- | ------ |
| script-tag core         | 542.34 kB | 555.44 kB | 556 kB |
| text engine (lazy)      | 44.35 kB  | 56.16 kB  | 57 kB  |
| partial: core + scatter | 165.90 kB | 165.91 kB | 166 kB |
| partial: core + geo     | 214.43 kB | 214.53 kB | 215 kB |
| SVG export (lazy)       | 9.36 kB   | 9.43 kB   | 9.5 kB |

## First alpha CI calibration (2026-10-09)

PR #39's Linux CI measured the full ESM bundle at 540.009 kB, compared with 538.05 kB
for the same entry locally. The observed 0.36% difference exceeded the previous estimate
of 0.3%, leaving the 540 kB budget short by 9 bytes. The budget is now 542 kB, providing
about 0.37% headroom above the CI measurement. The 560 kB hard ceiling is unchanged.
No runtime code or optional-package boundaries changed: geo and graph remain separate
entries, and heavy rendering is already lazy. The shared runtime and synchronous Express
helpers must remain available in the initial chunk. The budget ledger records this calibration.

## Sizes after the V2-B1 pipeline extraction (2026-10-11)

The shared chart and interaction state and stage functions add 1.15 kB to
`partial: core + graph`, measured locally against the `v1.0` snapshot: 235.97 → 237.12 kB.
Its budget changes from 236 to 238 kB
with a ledger entry in `tests/bundle/size/policy.ts`. The old budget was already within 0.03 kB
locally and expected to fail on CI after V2-A3. The earlier 0.36% local/CI difference would put
the new entry near 238.0 kB; this is an estimate, not a new CI run.

Animation hook construction now lives in the existing lazy animation chunk. Update batching,
mounting, calc, layout and selection remain synchronous and available on the first draw. The
full ESM entry measures 540.83 kB locally against its unchanged 542 kB budget and 560 kB ceiling.
The same 0.36% estimate would put it near 542.8 kB on CI: its CI calibration remains open in
V2-A3. The other local size gates pass, and the lazy-chunk accounting still detects eager or
mixed chunks.

## Sizes after the V2-B2 async calc boundary (2026-10-11)

The promise-aware pipeline, abort signals and caller handoff add 0.47–0.55 kB locally to the
initial entries, compared with the completed V2-B1 split. Core + graph3d measures 224.39 kB
(previously 223.89 kB) and exceeds its 224 kB gate; its budget is 226 kB with a named ledger
entry. These scheduler operations are needed from the first draw. Worker implementation and
heavy algorithms remain future work and will have separate entries.

Core + graph is 237.59 kB against 238 kB; full ESM is 541.30 kB against 542 kB; 2D IIFE is
692.62 kB against 693 kB. Those budgets and the 560 kB ceiling are unchanged. The historical
0.36% CI difference would put graph near 238.45 kB and full near 543.25 kB; these estimates
remain unverified under V2-A3. Passing local gates does not close that CI calibration task.

## Sizes after the shared calc host (2026-10-11)

The optional `@mk7s/holochart-runtime/worker` entry measures 2.79 kB locally and has a 3 kB gate.
It exposes transferable transport, a cooperative handler, pauses and buffer ownership helpers.
Avoiding a runtime import of core for a warning sink trims it from 8.57 kB; the API uses a
plain callback type and the entry does not initialize registry/colour tables.

Graph's existing lazy worker client/handler/bundling chunk uses the shared host and grows from
8.24 to 8.76 kB; its ledger-backed gate is 9 kB. Shared transport is charged to the algorithm
chunk using it, with the standalone generic entry also measured separately. Core + graph stays
237.59 kB, graph3d stays 224.39 kB and full ESM stays 541.30 kB. The packaged standalone graph
worker is 29.81 kB against 30.5 kB. Local gates pass; this does not close CI calibration in V2-A3.

The async failure-recovery audit adds 0.07 kB to the initial entries: full ESM is 541.37 kB,
core + graph 237.67 kB, core + graph3d 224.46 kB, scatter 158.99 kB and basic 251.88 kB.
All local limits still pass without another budget change. Scatter now has only about 10 bytes
of local room; the already-open CI calibration is still required. Invalidated calcdata is not
exposed during pending work, and a partial failed batch forces a complete retry rather than
allowing a style-only edit to reuse stale geometry.

## Sizes after histogram worker calc (2026-10-11)

The native synchronous histogram calc stays in the initial entry. Automatic bins, aggregation
steps and worker transport load through `stats-calc-lazy`: 8.74 kB locally against 10 kB.
The standalone `calc-worker.js` is 17.64/19 kB. The classic script loads its client/fallback from
`holochart-stats-calc.js` on request, 20.04/21.5 kB, then starts the separate worker. Both
standalone builds reject static and dynamic imports. The initial IIFE stays at 692.98/693 kB;
full ESM is 541.80/542 kB. These use the gate's level-9 gzip setting.

Passing `config.worker` into calc costs about 0.015 kB in an isolated scatter bundle. The gated
scatter entry is 159.002 kB, just over its old 159 kB cap; a named ledger line sets it to
159.1 kB. Basic (251.89/252), graph (237.68/238), graph3d (224.47/226), full ESM and IIFE keep
their budgets. Hosted CI calibration remains open in V2-A3; these are local measurements.

## Sizes after iso/volume worker calc (2026-10-12)

The 3D algorithm is a 6.12 kB lazy chunk against 6.5 kB. With stats and 3D both consuming the
generic host, it is emitted separately: 2.71/3 kB, explicitly gated instead of report-only lazy
code. Stats' algorithm is 6.33 kB plus that host. A single-algorithm bundle still charges an
inlined host to its own algorithm chunk.

The 3D standalone worker is 14.21/15 kB and optional script client 16.85/18 kB. The 3D add-on
loads the sibling files on demand; its initial IIFE is 112.24/115 kB. Full ESM is 542.47 kB,
up 0.67 kB from the histogram checkpoint, with a 543 kB budget and ledger for native routing,
deferred color extents and prepared position/texture caches. The 560 kB ceiling and 2D IIFE's
693 kB budget are unchanged. These are local level-9 gzip figures; V2-A3 CI calibration stays open.

## Sizes after worker-prepared mesh assembly (2026-10-12)

The optional `render/geometry` entry is 1.67/1.8 kB. It assembles normals, expanded attributes,
draw indices, bounds and centered intensity without renderer imports. The consuming 3D lazy
algorithm is 7.68/8 kB, the standalone worker 15.84/16.5 kB and the script client/fallback
18.42/19 kB. Ledger entries name this added work; the size splitter charges the helper to its
consumer rather than leaving it in unbudgeted lazy code.

Full ESM is 542.50/543 kB, 2D IIFE is 692.98/693 kB and the 3D IIFE is 112.59/115 kB.
The mesh primitive is 10.95/11.7 kB. Their budgets are unchanged. These local level-9 gzip
measurements do not close the CI calibration task in V2-A3.

## Sizes after streamtube worker calc (2026-10-12)

The shared 3D lazy client/fallback grows from 7.68 to 10.63 kB with streamtube grid detection,
RK4 integration, bounded sorting and paged output assembly. Its gate is 11 kB. The standalone
worker is 19.14/20 kB and optional script client/fallback 21.79/22.5 kB. Each increase has a
ledger entry naming the added algorithm and measured cost. The script add-on shares the same
host and cancellation boundary for every field task; its calc module remains optional.

Full ESM is 542.69/543 kB and the 3D IIFE is 112.83/115 kB. Native synchronous streamtube math
remains available, while cooperative math loads lazily. These are local level-9 gzip figures;
CI calibration remains open in V2-A3.

## Sizes after the contour gap-stage migration (2026-10-12)

Contour gap filling joins the stats worker. Density contours also route binning through the
host, and both traces preserve native synchronous timing when worker calc is disabled.
Removing duplicate provider paths keeps full ESM at 543.00/543 kB locally. The 2D IIFE grows
from 692.98 to 693.23 kB: its 694 kB ledger-backed gate names worker dispatch, result/cancellation
checks and the optional script-client boundary. Gap math remains outside the initial script.

Stats' lazy algorithm is 7.04/10 kB, standalone worker 18.25/19 kB and optional script client
20.73/21.5 kB. Their gates are unchanged. These local level-9 gzip measurements do not close
V2-A3 CI calibration; contour tracing, smoothing, masks and regions are still native work.

## Sizes after the complete contour-field worker (2026-10-12)

Stats' lazy math grows from 7.04 to 11.18 kB with bounded tracing, smoothing, mask clipping,
region/constraint assembly and paged path storage. Its ledger-backed gate is 11.5 kB. The
standalone worker is 23.39/24 kB and optional script client/fallback 25.98/26.5 kB. Those
artifacts include the same field pipeline and still reject imports; shipped IIFEs pass native
pixel/export comparisons. Each increase has a measured algorithm-cost ledger entry.

The field-result facade removes duplicated page assembly: initial full ESM is 542.90/543 kB,
down from 543.00 kB at the gap-stage checkpoint. The 2D IIFE is 693.40/694 kB. Their limits
are unchanged. These local level-9 gzip figures do not close V2-A3 CI calibration; grid
preparation and early color-domain scans remain main-thread work.

## Sizes after shared private copying and contour statistics (2026-10-12)

The optional runtime worker entry grows from 2.79 to 3.32 kB and has a 3.5 kB ledger-backed
gate. Its copier is shared by stats and 3D: the multi-consumer host/copy chunk is 3.22/3.5 kB,
with bytes charged once. Stats' transfer envelope and returned contour statistics are
11.56/12 kB lazy, while its standalone script client/fallback is 26.93/27.5 kB. The standalone
stats worker stays within 24 kB (23.54 kB); the 3D script client stays within 22.5 kB (21.92 kB).

Contour grid prep skips native gap filling and statistics before worker dispatch. The result
caches statistics for descriptions; small dispatch/cache and URL-cancellation hooks grow full
ESM from 542.90 to 543.27 kB, with a 544 kB ledger-backed limit. Heavy copying and field math
remain lazy. The 2D IIFE is 693.79/694 kB. These are local level-9 gzip measurements; the
560 kB hard ceiling and the still-open V2-A3 CI calibration are unchanged.

## Sizes after raw contour grid preparation (2026-10-12)

Raw contour values and coordinates now prepare in the worker before field math; fallback yields
through matrix/column construction, scale conversion, periods, stable sorting, categories, range
breaks, edges and contour points. The pure native grid still serves heatmaps and synchronous
contours. Stats lazy math is 14.37/15 kB, the standalone worker is 26.73/27 kB, and the optional
script client/fallback is 30.36/31 kB. Each increase has a measured cause in the append-only ledger.

The 2D script entry is 694.20/695 kB. Initial code selects raw-grid preparation and validates
built-in/custom axis mappings, including across the script/client boundary; it does not include
the cooperative algorithms. Full ESM remains within its unchanged 544 kB gate. All local gates
pass; the 560 kB hard ceiling and still-open V2-A3 CI calibration are unchanged. Eleven Chromium
checks confirm actual worker dispatch, strict-CSP grids, original buffer ownership and matching
first-draw/export pixels in Vite and shipped IIFEs. These are level-9 gzip measurements, not CI
or first-draw latency results.

## Sizes after the transferable hover-index foundation (2026-10-12)

The pure `render/picking` subpath measures 5.10/5.5 kB, retaining ISC notices on its two
Flatbush-derived source modules, and including CPU queries and cooperative
Flatbush-compatible preparation. It has no renderer/GPU imports. The builder remains outside
initial chart entries. Constant-time adoption and the id-ownership guard add about 0.14 kB to
entries using PointIndex: core/scatter is 159.20/159.5 kB, basic 252.04/252.5 kB and core/geo
209.16/209.5 kB. Each limit has a measured ledger cause; full ESM remains 543.98/544 kB and the
2D IIFE 694.34/695 kB with unchanged limits. These are local level-9 gzip results; CI calibration
and production hover-worker dispatch remain open.

## Sizes after scatter worker preparation (2026-10-12)

Basic interaction math is now an explicit lazy part: 2.76/3.2 kB, separately from the shared
3.22/3.5 kB transport/copier. Its standalone worker is 5.32/6 kB and optional script client with
sliced fallback is 7.98/8.5 kB. Pure point-tree construction, sorted flags, bounds and radius
summaries stay outside the initial chart entry; first-query native tree construction is avoided
for prepared scatter.

The final-coordinate hook and guarded cache/URL lifecycle add about 0.6 kB initially. Full ESM
is 544.53/545 kB, 2D IIFE 695.21/696 kB, core/scatter 159.77/160 kB, basic 252.77/253.5 kB,
core/geo 209.74/210 kB and graph 238.31/239 kB. Every increase has a measured ledger cause;
the hard ceiling stays 560 kB. Fourteen Chromium checks pass, including CSP metadata, source
100k scatter and IIFE native/worker image equality. These local level-9 gzip checks do not
prove hosted CI, other hover-cache migration or first-draw input-latency targets.

## Sizes after the V2-A3 fixes (2026-10-11)

Measured locally, before (commit 1e5e4cd) and after the bug fixes of backlogv2 V2-A3. CI measures
about 0.3% more; the last column is that estimate, not a CI run.

| Entry                          | Before    | After     | Expected on CI | Budget       |
| ------------------------------ | --------- | --------- | -------------- | ------------ |
| partial: core + scatter        | 155.18 kB | 157.31 kB | ≈ 157.8 kB     | 157 → 159 kB |
| partial: basic                 | 248.87 kB | 250.15 kB | ≈ 250.9 kB     | 250 → 252 kB |
| @mk7s/holochart (full, ESM)    | 538.05 kB | 539.65 kB | ≈ 541.6 kB     | 542 kB       |
| partial: core + geo            | 205.02 kB | 207.20 kB | ≈ 207.8 kB     | 209 kB       |
| partial: core + graph          | 233.83 kB | 235.97 kB | ≈ 236.7 kB     | 236 kB       |
| partial: core + graph3d        | 220.47 kB | 222.71 kB | ≈ 223.4 kB     | 224 kB       |
| @mk7s/holochart IIFE, 2D       | 688.38 kB | 689.90 kB | ≈ 692.0 kB     | 693 kB       |
| @mk7s/holochart 3D add-on IIFE | 111.33 kB | 111.40 kB | ≈ 111.7 kB     | 115 kB       |

- **Where the 2.13 kB of core + scatter comes from**, by applying the fixes one package at a
  time: core 1.00 kB, render 0.36 kB, runtime 0.50 kB, traces-basic 0.27 kB. Most of core's share
  is the typed-array decoder, which coercion now reaches (figures may give data arrays as
  `{ dtype, bdata, shape }`). The entries that already carried it through `fromJSON` grow by 0.14
  to 0.23 kB from core.
- **Two budgets were raised**, with ledger lines in `tests/bundle/size/policy.ts`.
- **`partial: core + graph` passes locally by 0.03 kB and is expected to exceed its budget on
  CI.** Its budget is not raised: that is a decision still to make.
- **The full bundle is expected within about 0.4 kB of its budget on CI.**

## Budgets

Sizes are **minified + gzipped**, in decimal kB (1 kB = 1000 bytes, size-limit's unit), and
**exclude three.js** unless stated.

| Entry                                                      | What it measures                                                                                         | Budget   |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | -------- |
| `partial: core + scatter`                                  | `createChart` + `register` from runtime, `scatter` trace                                                 | 159 kB   |
| `text engine (lazy chunk …)`                               | the SDF text engine chunk, loaded on first text use                                                      | 49 kB    |
| `fill primitive (lazy chunk …)`                            | fill primitive + earcut + exact fill rules, on first fill                                                | 9.4 kB   |
| `animation (lazy chunk …)`                                 | transitions, frames and `animate`, on first animation                                                    | 6.4 kB   |
| `line level of detail (lazy chunk …)`                      | min/max pyramid for lines of 100k+ points, on first use                                                  | 2.3 kB   |
| `custom marker symbols … (lazy chunk)`                     | SVG-path SDFs, image and glyph atlases, on first use                                                     | 3.9 kB   |
| `pattern fills (lazy chunk …)`                             | Plotly's pattern rules, shader code and attribute writer, on first pattern                               | 2.25 kB  |
| `style rules and functions (lazy …)`                       | `styleRules` and function-valued attributes, on first use                                                | 4 kB     |
| `chart summaries and data table (…)`                       | generated summaries and the visible data table (two chunks, summed)                                      | 5.8 kB   |
| `default font, regular face (lazy …)`                      | TeX Gyre Heros Regular chunk, loaded on first text use                                                   | 95 kB    |
| `default font, bold face (lazy …)`                         | the bold face chunk, loaded when bold text is drawn                                                      | 95 kB    |
| `default font, italic face (lazy …)`                       | the italic face chunk, loaded when italic text is drawn                                                  | 98 kB    |
| `default font, bold italic face (…)`                       | the bold italic face chunk                                                                               | 95 kB    |
| `partial: basic`                                           | runtime + components + traces-basic + themes (all exports)                                               | 252 kB   |
| `controls views (lazy chunks of basic)`                    | menus, sliders, range selector/slider, selections views                                                  | 16 kB    |
| `figure edit controls (lazy chunk of basic)`               | text inputs and keyboard and pointer position handles, loaded with the first editable figure             | 3.55 kB  |
| `keyboard navigation and legend keys (…)`                  | data keyboard navigation (first focus) and legend keys (two chunks)                                      | 5.7 kB   |
| `legend scrolling (lazy chunk of basic)`                   | scrolled legend viewport, scrollbar, wheel/drag/touch/keyboard scrolling, on first overflow              | 1.8 kB   |
| `@mk7s/holochart (full, ESM)`                              | everything the full bundle exports, 3D included                                                          | 542 kB   |
| `sankey flow particles (lazy chunk of full)`               | the `link.flow` particle primitive, on first sankey flow                                                 | 3.6 kB   |
| `3D mesh primitive and lighting (lazy …)`                  | mesh primitive, lighting, light rigs, material types, transparency sorting, on first 3D mesh             | 11.7 kB  |
| `3D lines, sprites and spheres (lazy …)`                   | 3D lines, sprite markers, sphere impostors, depth sorting, on first 3D lines or markers                  | 10.7 kB  |
| `2.5D view and extrusion primitive (…)`                    | 2.5D camera, projector, stencil clipping, prisms, extrusion primitive, on first `view3d` or `depth`      | 13.5 kB  |
| `2.5D view component (lazy chunk of full)`                 | the `layout.view3d` component's view: tilted axes and grids, turning drags, on first `view3d`            | 2.7 kB   |
| `trace keyboard stops and 3D descriptions …`               | the trace packages' accessibility chunks (one per package, summed), on first keyboard focus              | 4.6 kB   |
| `partial: core + geo`                                      | runtime + the geo package (`tracesGeo`): the geo subplot, scattergeo, choropleth, d3-geo                 | 209 kB   |
| `3D globe (lazy chunks of core + geo)`                     | what draws a `globe3d` subplot: sphere geometry, base layers, the traces' globe views, on first globe    | 11.9 kB  |
| `extra map projections (lazy chunk of core + geo)`         | the 68 projection types of d3-geo-projection, when a figure names one                                    | 13.3 kB  |
| `country names (lazy chunk of core + geo)`                 | the table of `locationmode: 'country names'`, on first use                                               | 15.8 kB  |
| `basemap 1:110m, countries and land (…)`                   | Natural Earth data a map at `resolution: 110` loads                                                      | 32.1 kB  |
| `basemap 1:110m, lakes, rivers, subunits (…)`              | loaded when a map shows them                                                                             | 8.95 kB  |
| `basemap 1:50m, countries and land (…)`                    | Natural Earth data a map at `resolution: 50` loads                                                       | 182.5 kB |
| `basemap 1:50m, lakes, rivers, subunits (…)`               | loaded when a map shows them                                                                             | 107.5 kB |
| `geo keyboard stops and view keys (…)`                     | the geo traces' accessibility chunk, on first keyboard focus                                             | 0.9 kB   |
| `partial: core + graph`                                    | runtime + the graph package (`tracesGraph`): the graph and chord traces and their layouts                | 236 kB   |
| `partial: core + graph3d`                                  | runtime + `tracesGraph3d`: the graph3d trace and the 3D scene it is drawn in                             | 226 kB   |
| `partial: core + decisiontree`                             | runtime + `tracesDecisionTree`: the decisiontree trace (HTML cards, export painting, tidy layout)        | 120 kB   |
| `graph keyboard stops (…)`                                 | the graph package's accessibility chunk (graph, graph3d, chord), on first keyboard focus                 | 3.8 kB   |
| `graph layout worker client and link bundling (…)`         | loaded when a graph first lays out off the main thread (`worker`) or bundles links (`link.bundle`)       | 8.7 kB   |
| `graph layout worker (dist/layout-worker.js)`              | the worker file itself, as shipped: every layout and the bundling, one file without imports              | 30.5 kB  |
| `@mk7s/holochart IIFE core (includes three)`               | `dist/holochart.iife.min.js` as shipped, with basic traces, components and themes                        | 550 kB   |
| `@mk7s/holochart all-in-one IIFE`                          | Standalone script with inline fonts, geo data and workers for offline embedding                          | 2050 kB  |
| `@mk7s/holochart statistics add-on IIFE`                   | Statistical traces and shared grid and contour algorithms                                                | 68 kB    |
| `@mk7s/holochart scientific add-on IIFE`                   | Scientific traces, sharing grid and contour code with statistics                                         | 32.5 kB  |
| `@mk7s/holochart hierarchy add-on IIFE`                    | Hierarchy traces; Sankey's view stays a companion                                                        | 31.5 kB  |
| `@mk7s/holochart financial add-on IIFE`                    | Financial traces, with price views and streaming math still on demand                                    | 27 kB    |
| `@mk7s/holochart Express add-on IIFE`                      | Figure builders and tabular data transforms                                                              | 33.5 kB  |
| `@mk7s/holochart 3D add-on IIFE (…)`                       | `dist/holochart-3d.iife.min.js` as shipped: the 3D package, render's 3D chunks and native constructors   | 121 kB   |
| `@mk7s/holochart presentation companion IIFE (…)`          | `dist/holochart-presentation.iife.min.js`, fetched for classic contact shadows or ambient occlusion      | 3.75 kB  |
| `@mk7s/holochart geo add-on IIFE (…)`                      | `dist/holochart-geo.iife.min.js` as shipped: the geo package and the 1:110m basemap (ADR-026)            | 140 kB   |
| `@mk7s/holochart Share companion IIFE (…)`                 | `dist/holochart-share.iife.min.js`, fetched when a chart's Share button is opened                        | 23 kB    |
| `@mk7s/holochart raster export companion IIFE (…)`         | `dist/holochart-raster.iife.min.js`, fetched for raster/CSV export or modebar export feedback            | 3 kB     |
| `@mk7s/holochart selection editing companion IIFE (…)`     | `dist/holochart-selection.iife.min.js`, fetched when a chart displays or styles a box or lasso selection | 4 kB     |
| `@mk7s/holochart PowerPoint export (on demand)`            | `dist/holochart-pptx-export.js`, fetched only when exporting a PowerPoint deck                           | 10 kB    |
| `@mk7s/holochart slide export companion IIFE (…)`          | `dist/holochart-slides.iife.min.js`, loaded by Share for export options and clipboard actions            | 3 kB     |
| `@mk7s/holochart description and table companion IIFE (…)` | `dist/holochart-a11y.iife.min.js`, loaded when a chart needs a description, insights or table            | 7 kB     |
| `@mk7s/holochart trace keyboard companion IIFE (…)`        | `dist/holochart-keyboard.iife.min.js`, loaded when a chart needs its trace keyboard stops                | 3.1 kB   |
| `PDF export (lazy chunks of core + scatter)`               | Optional PDF renderer and its dependencies, not loaded with the text engine                              | 260 kB   |
| `@mk7s/holochart-export (entire Node entry)`               | Chromium glue plus figure validation, conversion, schema and sharing, with dependencies external         | 12.5 kB  |
| `@mk7s/holochart-mcp (Node glue only)`                     | MCP server handlers and adapters, with dependencies and generated catalog files excluded                 | 7.5 kB   |
| `@mk7s/holochart-traces-map`                               | `export *` of the tile-map package; MapLibre is a lazy chunk loaded with the first map                   | 142 kB   |
| each `@mk7s/holochart-*` package                           | `export *` of that package                                                                               | report   |
| `@mk7s/holochart-traces-geo`                               | `export *` of the geo package, which the full bundle never imports (ADR-026); gated by the rows above    | report   |
| `@mk7s/holochart-traces-graph`                             | `export *` of the graph package, which the full bundle never imports (ADR-029); gated by its row         | report   |

The classic core budget includes the bundled three.js and is independent of the ESM budget.
It does not include the family companions, which have their own budget rows. Per-package ESM
entries are reported but not gated.

Since M6 the script-tag build is **split** (ADR-015), and since SPLIT-2 `holochart.iife.min.js`
carries only the basic traces: it loads the other 2D trace families a figure needs from next to
itself (`holochart-stats`, `-sci`, `-hier` and `-finance.iife.min.js`). Three features load the same
way the first time a figure uses one: menus, sliders and range controls (`holochart-controls`),
marker density (`-density`) and animation (`-animation`). A line chart loads that one script, 429.9 kB
with Brotli (69.4% of the 619.7 kB before SPLIT-2), and
`holochart-all.iife.min.js` has everything in one file. Pages with 3D charts add
`holochart-3d.iife.min.js` after it. The add-on carries the 3D package, render's 3D primitives and
the native Three.js light and mesh material constructors. It uses the main script's Three.js
base classes, renderer, core, runtime and traces-basic. Contact shadows and ambient occlusion
fetch `holochart-presentation.iife.min.js` when enabled. The ESM full bundle keeps the 3D
package: its heavy code is in the two lazy 3D rows, loaded the first time a scene draws a mesh or
3D lines and markers.

An ESM entry's size is its **initial** download. Code an entry loads on demand with a dynamic
`import()` is its **lazy** size, reported next to it: the SDF text engine (troika-three-text,
bidi-js, webgl-sdf-generator, troika-worker-utils, troika-three-utils; plan E21.5), which has its
own gated row, the fill primitive (below, plan E21.6), the controls' views (below, E21.6), the
animation code (below, E7.3 / E7.4), and the built-in default font (below). So core + scatter
costs its initial size before the first frame, the text engine's size plus the regular font face
once it draws a label, the fill chunk once it draws a fill, and the animation chunk once it
animates; `basic` adds a control's chunk once a figure shows that control.

The **fill primitive** (plan E21.6) — the fill mesh and shaders, earcut, and the exact
even-odd / nonzero code (`fill-arrangement.ts`) — loads the first time a chart draws a fill:
scatter `fill` and stacked areas, filled shapes, annotation boxes and arrowheads. Charts draw
fills through `LazyFillPrimitive` (render's `fill-loader.ts`), whose `ready` covers the load, so
`chart.ready`, update promises and image export wait for it like they wait for text. It is
measured on its own and reported in the **Fill** column. `FillPrimitive` and
`createFillPrimitive` stay public, synchronous exports; since a module that is also statically
reachable is never split into a chunk, render's ESM build emits the lazy entry as a separate file,
`dist/fill-lazy.js`, with its own copy of the fill modules and the shared helpers imported from
`./index.js` (see `packages/render/tsdown.config.ts`). Apps that import the public fill exports
(the `render` namespace of the full bundle, or render's `export *`) therefore keep a copy in their
initial chunk and still load the lazy one on the first fill (5.6 kB, as earcut is already there).
The IIFE inlines the chunk (its Fill column reads "inlined").

The **controls' views** (plan E21.6, M3 wave 2) — the DOM views of the update menus, sliders and
range selector, the range slider's thumbnail, masks and drag handling, and the selection outlines,
with the code only they use (the API command dispatch and binding tracking shared by menus and
sliders, the range selector's date math, the range slider's drag math, the selection outline
geometry) — load the first time a figure uses that component: a non-empty `layout.updatemenus` or
`layout.sliders`, an x axis with a visible `rangeslider` or `rangeselector`, or a visible
`layout.selections` item. Schemas, defaults and margin pushes stay in the package entry (validation,
`supplyDefaults` and layout need them synchronously). The components draw through
`lazyRenderer` (components' `src/shared/lazy-view.ts`): until the view has loaded, the component
holds a hidden placeholder primitive whose `ready` covers the load and the view's creation, so
`chart.ready`, update promises, image export and `componentsReady` wait for it like they wait for
text and layout images; the view is then created with the latest draw context, and its DOM is
moved to where a synchronously created view would have mounted it (an anchor left in the draw
order), so the tab order of the chart's controls is unchanged. Once loaded (by any chart), views
are created synchronously, as before. Nothing imports these modules statically, so components'
ESM build emits each as its own chunk, `dist/controls-<component>-<hash>.js`, plus
`dist/controls-shared-<hash>.js` for the command code menus and sliders share (chunk names are set
in `packages/components/tsdown.config.ts`); code they share with the entry lands in shared chunks
that `index.js` imports. To keep that code out of the package entry, the view factories
(`createUpdatemenusView`, `createSlidersView`, `cssEasing`, `createRangeselectorView`) and those
view-only helpers are no longer exported (they were unreleased); their types still are. The five
chunks are measured summed, gated by their own row and reported in the **Controls** column; the
IIFE inlines them.

The **animation code** (plan E7.3, E7.4, M3 wave 3) — the transition engine (interpolation of
numbers, OKLab colors, per-point arrays matched by `ids`, axis ranges), Plotly's easings, the frame
list and `baseframe` merging, and `animate`'s queue and timing — loads the first time a chart
animates: `chart.animate`, `addFrames` / `deleteFrames` (and the functional wrappers), or `react`
with a `layout.transition`. The chart methods stay in the runtime entry and load
`src/anim/animation.ts` with a dynamic `import()`; runtime's ESM build emits it as
`dist/animation-<hash>.js` (code it shares with the entry, such as the update planner, lands in a
shared chunk that `index.js` imports). It is measured on its own, gated by its row and reported in
the **Animation** column; the IIFE inlines it. The sliders' handle glide keeps its CSS
`cubic-bezier` approximations of the easings, so the exact easing curves stay out of the initial
bundle.

The **default font** (plan E2.18) is TeX Gyre Heros, shipped with render in four faces. For ESM
consumers each face is a generated module exporting the OTF file as a base64 `data:` URL
(`packages/render/src/fonts/generated/`, from `packages/render/fonts/*.otf` by
`node scripts/fonts/generate-default-fonts.ts`; `tests/build/default-fonts.test.ts` fails when
they are stale), imported with a dynamic `import()`, so every bundler emits it as its own lazy
chunk. Text in the ASCII range and a few symbols uses a Latin subset of the face instead
(`latin-generated/`, by `scripts/fonts/generate-latin-subsets.py`), and the regular subset is part of
the text engine chunk, so plain text loads no font chunk. A page loads one face at a time, so the faces are measured one by one, each with a gated row, and reported summed in the
**Fonts** column; they never count toward an initial size. Base64 costs about a third over the
binary: a face is ~134 kB raw, ~64 kB gzipped as an `.otf`, and ~86 kB gzipped as a chunk. The
IIFE contains only the regular Latin subset: the other faces ship as `dist/fonts/*.otf` next to the script and are
fetched relative to it (its Fonts column reads "files"). Apps that prefer to self-host the files
set `configureText({ defaultFontFaces })` (see the styling guide).

Entries and budgets live in one place, [`tests/bundle/size/entries.ts`](../../tests/bundle/size/entries.ts),
which [`.size-limit.ts`](../../.size-limit.ts) reads. The bundle smoke tests
(`tests/bundle/*.spec.ts`) check that the lazy chunks load in a browser: the font faces
(`esm-fonts.spec.ts`), the fill chunk (`esm-fill.spec.ts`: not requested without fills, drawn when
`chart.ready` resolves), the controls' chunks (`esm-controls.spec.ts`: none requested by a figure
without controls, only the used component's chunks otherwise, drawn and in DOM order when
`chart.ready` resolves), the IIFE's inlined engine and fill code (`iife.spec.ts`), and the
IIFE's companions for controls, marker density and animation (`iife-features.spec.ts`).

## Budget policy

Plan risk R9. Through ship wave R2 the budgets were raised more than a dozen times, mostly "by
decision" after a wave had already outgrown them (the history is in the sections below and in the
comments of `entries.ts`). Since ship wave R3 a budget is a commitment, and changing one has a
cost:

1. **A budget changes only with a ledger line.** [`tests/bundle/size/policy.ts`](../../tests/bundle/size/policy.ts)
   holds every budget as it was when the policy began (`BUDGETS_AT_ADOPTION`) and an append-only
   ledger of changes since (`BUDGET_CHANGES`). The `limit` of an entry in `entries.ts` must be its
   adopted budget or the `to` of its latest ledger line; a new budgeted entry starts with a line
   (`from: 'new'`), a removed one ends with one (`to: 'removed'`).
2. **A ledger line names its cause**: what grew (the features or dependencies), by how much (kB
   measured before and after, on CI), and why the code could not load lazily or be trimmed
   instead. "By decision" is not a cause. Lowering a budget takes a line too: it says what made
   the room.
3. **The full ESM bundle has a hard ceiling of 560 kB** (`FULL_ESM_CEILING_KB`: the M6 budget of
   540 kB plus 20 kB). Its budget can be raised up to the ceiling and no further. At the ceiling,
   new code goes into a lazy chunk or an add-on package, or something else gets smaller first.
   Moving the ceiling takes an ADR, not a ledger line.

Order of work when an entry is over budget: make the new code lazy (a dynamic `import()` behind
first use, as the fill, controls and animation chunks are), then trim, and only then raise the
budget, to the measured size on CI plus at most 2 % (CI measures about 0.3 % more than a local
macOS run, and CI is the reference).

`checkBudgetPolicy` enforces rules 1–3 mechanically: `pnpm test` runs it
(`tests/bundle/size/policy.test.ts`), and `.size-limit.ts` runs it before `pnpm size` measures
anything, so a raised `limit` without a ledger line, a line without a cause, or a full ESM budget
over the ceiling fails locally and in the `unit` and `bundle size` CI jobs. What it cannot check
is whether a cause is a good one; that is the reviewer's part.

## Running it

```sh
pnpm size          # build packages, bundle each entry, run size-limit (fails over budget)
pnpm size:report   # Markdown table (after `pnpm size`); --base <main.json> adds deltas
```

How it measures: [`tests/bundle/size/bundle.ts`](../../tests/bundle/size/bundle.ts) bundles each
entry from the packages' built `dist/` with rolldown (the bundler behind tsdown and Vite 8),
tree-shaken and minified, with `three` external and every other dependency (d3, troika, earcut,
flatbush, workspace packages) included, the way an app bundler would. Code splitting is on, as in
an app: each dynamic `import()` becomes its own chunk. The entry chunk plus every chunk it imports
statically is written to `<id>.js` (the **initial** size); the lazy chunks measured on their own
(`LAZY_PARTS`) go to `<id>.lazy.<part>.js` — the fill chunk (render's `dist/fill-lazy.js` and
earcut) to `<id>.lazy.fill.js`, the controls' views (components' `dist/controls-*.js`) to
`<id>.lazy.controls.js`, the animation code (runtime's `dist/animation-*.js`) to `<id>.lazy.animation.js`, each font face to `<id>.lazy.font-<face>.js` — and every other
chunk to `<id>.lazy.js` (the **lazy** size), so each output chunk is counted exactly once and
nothing drops out of the numbers (a chunk mixing a part with other code fails the script).
`manifest.json` records which packages the lazy chunks contain and which parts exist.
size-limit (`@size-limit/file`) then gzips the results; a `lazyOf` entry in `entries.ts` gates
another entry's lazy file, or with `lazyPart` one of its parts (the text-engine, fill, animation and
font rows measure core + scatter's, the controls row basic's), and `bundle.ts` fails if that entry
has no such chunks. The report adds per-entry **Lazy**, **Fill**, **Controls**, **Animation** and
**Fonts** columns (gzip level 9, like size-limit; Controls sums the components' chunks, Fonts the
faces). The IIFE is
measured as built: the build inlines the text engine and the fill code (as modules initialized on
first use), so its lazy columns read "inlined". Its companions have their own rows.

Until an entry's named exports exist (for example `scatter` before the scatter trace lands), that
entry measures the whole package instead and the report adds a footnote.

In CI, the job writes the table to the job summary, uploads `size.json` as the `size-report`
artifact, compares with the latest successful `main` run, and posts or updates one PR comment
(same-repo PRs only; fork PRs get a read-only token, so they get the job summary only).

## Sizes after large graphs (G5, G7, G10, 2026-10-06)

The final rows of the graph package. A `graph` layout can now run off the main thread and be
drawn while it settles (`worker`), a large graph is drawn with a level of detail that follows the
zoom (`lod`), and links can be bundled (`link.bundle`). Measured with `pnpm size` locally.

| Entry                                                        | Size      | Budget  |
| ------------------------------------------------------------ | --------- | ------- |
| partial: core + graph                                        | 233.83 kB | 236 kB  |
| the same before large graphs (G5 and G10 in)                 | 226.91 kB | 231 kB  |
| the same before the pointer and the descriptions (G2–G4, G8) | 218.54 kB | 223 kB  |
| graph layout worker client and link bundling (lazy chunk)    | 8.24 kB   | 8.7 kB  |
| graph keyboard stops (lazy chunk)                            | 3.60 kB   | 3.8 kB  |
| graph layout worker (`dist/layout-worker.js`)                | 29.77 kB  | 30.5 kB |
| partial: core + graph3d                                      | 220.47 kB | 224 kB  |
| keyboard navigation and legend keys (lazy chunks of basic)   | 5.57 kB   | 5.7 kB  |
| `@mk7s/holochart` (full, ESM)                                | 538.05 kB | 540 kB  |
| `@mk7s/holochart` IIFE, 2D (includes three)                  | 688.37 kB | 693 kB  |
| `@mk7s/holochart-traces-graph` (all)                         | 233.10 kB | report  |

What the numbers say:

- **Large graphs add 6.9 kB to the first chunk**, which is what has to answer at once. By module,
  minified alone: the view side of a layout that is still to come (asking for it, drawing the
  positions the worker reports once per frame, holding `chart.ready`) 1.55 kB; what a calc waits
  for, the rule for `worker` and the answers that are kept, 1.36 kB; the level of detail 1.35 kB;
  the spatial index of the links that hover uses 1.05 kB; the rest, about 1.5 kB, is in calc, the
  view, the link geometry that is patched while a node is dragged, and the three attributes.
- **8.2 kB load on demand**: the client of the layout worker (2.2 kB alone), the handler it runs
  on the main thread in slices when no worker can be started (1.4 kB), the protocol (0.8 kB),
  force-directed bundling (3.3 kB) and hierarchical bundling (1.6 kB). A figure loads the chunk
  the first time one of its layouts runs off the main thread or its links are bundled; with the
  defaults (`worker: false`, no bundling) it never does.
- **That chunk is a copy.** The package's entry exports the same modules (`layoutInWorker`,
  `setGraphWorkerUrl`, `bundleLinks`, …) for apps that lay graphs out themselves, and a module the
  entry imports stays in the entry's chunk however lazily someone else imports it: with one copy
  the row measured 241.43 kB. The package build therefore points the trace's `import()` at
  copies of those modules under ids of their own (`packages/traces-graph/tsdown.config.ts`); an
  app that uses none of the entry's exports drops the entry's copy like any unused code. Both
  copies share the one worker of the page (`src/worker/shared.ts`, which is in the build once).
- **The layouts are in three places**: the first chunk (calc runs them), the lazy chunk imports
  them from there, and the worker file carries its own copy, because a worker shares no chunk
  with the page.
- **`partial: core + graph3d` no longer carries the 2D layouts it never runs.** Its calc took
  the registry of custom layouts from `layout/index.ts`, the table of every built-in layout.
  The registry is now a file of its own (`layout/registry.ts`) and `graph3d` imports it from
  there: the row went from 234.58 kB to 220.47 kB, and its budget from 236 kB to 224 kB.
- **Three budgets outside the package moved** (ledger lines in `tests/bundle/size/policy.ts`):
  the keyboard chunk of basic to 5.7 kB (two additions to the keyboard contract, 0.09 kB), the
  graph keyboard stops to 3.8 kB, and the 2D script-tag build to 693 kB (Express gained
  `graph`, `chord` and `adjacencyMatrix`, about 3.0 kB; it has no lazy chunks). The full ESM
  bundle is at 538.05 of 540 kB, about 0.3 kB under its budget once CI's margin is counted.
- **Still not lazy, and next if the graph row has to shrink**: the view side of the stream
  (1.55 kB, by loading it with the first calc that waits) and the node drag (about 4 kB, on the
  first press on a node).

## Sizes after the graph package (G1, 2026-10-06)

Network graphs are a package of their own, `@mk7s/holochart-traces-graph`, which the full bundle
does not import (ADR-029): an app adds it with `import '@mk7s/holochart/graph'`. A test bundles
the full entry as an app would and fails if a module of the graph package is in it
(`tests/bundle/esm-no-graph.spec.ts`). The package has one budgeted row, on a
`partial: core + graph` entry: the runtime with `tracesGraph` registered. It has no lazy chunks of
its own; what the entry loads on demand is the runtime's and render's (text engine, fonts, fill,
markers, animation, keyboard), which the core + scatter rows gate. The budget is the measured
size plus about 2 %. Measured with `pnpm size` locally.

| Entry                                | Size      | Budget |
| ------------------------------------ | --------- | ------ |
| partial: core + graph                | 185.59 kB | 190 kB |
| the same, `graph` registered alone   | 176.05 kB | —      |
| partial: core + scatter              | 155.06 kB | 157 kB |
| full, ESM                            | 534.86 kB | 540 kB |
| `@mk7s/holochart-traces-graph` (all) | 117.71 kB | report |

What the numbers say:

- **A graph costs 21.0 kB** over core + scatter: the trace (model, calc, links with arrowheads
  and curves, box nodes, labels, legend, hover and selection) and the preset, circular and grid
  layouts. The rest of the entry is what scatter also needs: the runtime, render's lines,
  markers, rects and text, and the parts of traces-basic the trace builds on. The second row is
  not an entry of its own: it was measured once, with `graph` in place of `tracesGraph`.
- **The chord trace adds 9.5 kB** to the row, since `tracesGraph` registers both.
- **`export *` of the package** also counts the layouts that no arrangement runs yet.

## Sizes after the graph layouts (G2–G4, 2026-10-06)

Every arrangement of the `graph` trace now runs its layout: force-directed, layered, the tidy and
radial trees, the dendrogram, the arc diagram and the hive plot. The layouts are part of the
`partial: core + graph` entry, not lazy chunks: calc is synchronous, so a layout that loaded on
demand would need a pending state and a second pass (ADR-029), and an app without a graph does not
load the package at all. The budget is again the measured size plus about 2 %. Measured with
`pnpm size` locally; the layouts on their own with a one-off bundle of each (minified, gzipped).

| Entry                                             | Size      | Budget |
| ------------------------------------------------- | --------- | ------ |
| partial: core + graph                             | 218.54 kB | 223 kB |
| the same before the layouts (preset, circular, …) | 185.59 kB | 190 kB |
| layered layout, alone                             | 11.76 kB  | —      |
| force layout (springs and ForceAtlas2), alone     | 7.29 kB   | —      |
| tidy tree, radial tree and dendrogram, together   | 4.99 kB   | —      |
| arc diagram layout, alone                         | 1.35 kB   | —      |
| hive plot layout, alone                           | 1.30 kB   | —      |
| the seven layouts, together                       | 25.58 kB  | —      |

What the numbers say:

- **The layouts are 25.6 kB of the 33.0 kB the entry grew by.** The layered layout is the
  largest: cycle breaking, network simplex ranking, crossing reduction, Brandes–Köpf placement,
  three kinds of routes and clusters. The three trees share their forest builder and contour
  pass, which is why they cost less together (5.0 kB) than their sum (9.8 kB).
- **The trace side is about 7 kB**: the option containers and their mapping to the layouts,
  routed and secondary links, the titles of cluster frames and hive axes, turned labels, box
  nodes that shrink to fit, the `force.simulate` animation and the tween of a folding tree.
- **The same layouts are in the layout worker** (`dist/layout-worker.js`, its own row): a worker
  shares no chunk with the page, so it carries its own copy.
- **The full bundle has no graph code**: `dist/index.js` imports nothing from the package (only
  its declarations name `GraphTrace`, for typed figures). It measured 534.86 kB in this tree,
  against 534.76 kB in the geo section below.
- **No layout is still to come**: the seven above are every arrangement of ADR-029 that needs
  one (`preset`, `circular` and `grid` were in the row before). What came after them is in the
  section "Sizes after large graphs" above: the pointer (G5), the descriptions (G10) and large
  graphs (G7), each with a ledger line.

## Sizes after the geo package (GEO2–GEO8, 2026-10-04)

Maps are a package of their own, `@mk7s/holochart-traces-geo`, which the full bundle does not
import (ADR-026): an app adds it with `import '@mk7s/holochart/geo'`. A test bundles the full
entry as an app would and fails if a module of the geo package, d3-geo, d3-geo-projection or
topojson-client is in it (`tests/bundle/esm-no-geo.spec.ts`). The package therefore has rows of
its own, on a `partial: core + geo` entry: the runtime with `tracesGeo` registered. Everything a
map loads on demand is a lazy chunk with a budget: the projections of d3-geo-projection, the
country-name table, the keyboard code, and the basemap data, two chunks per resolution
(ADR-024). Budgets are the measured size plus about 2 %. Measured with `pnpm size` locally.

| Entry                                      | Before          | After     | Budget   |
| ------------------------------------------ | --------------- | --------- | -------- |
| full, ESM                                  | 533.75 kB       | 534.76 kB | 540 kB   |
| partial: core + scatter                    | not re-measured | 154.95 kB | 157 kB   |
| partial: core + geo                        | —               | 204.77 kB | 209 kB   |
| 3D globe (lazy)                            | —               | 11.58 kB  | 11.9 kB  |
| extra map projections (lazy)               | —               | 12.94 kB  | 13.3 kB  |
| country names (lazy)                       | —               | 15.40 kB  | 15.8 kB  |
| basemap 1:110m, countries and land (lazy)  | —               | 31.30 kB  | 32.1 kB  |
| basemap 1:110m, lakes, rivers, subunits    | —               | 8.68 kB   | 8.95 kB  |
| basemap 1:50m, countries and land (lazy)   | —               | 178.28 kB | 182.5 kB |
| basemap 1:50m, lakes, rivers, subunits     | —               | 104.99 kB | 107.5 kB |
| geo keyboard stops and view keys (lazy)    | —               | 0.79 kB   | 0.9 kB   |
| keyboard navigation and legend keys (lazy) | 5.42 kB         | 5.48 kB   | 5.5 kB   |
| IIFE (2D, includes three)                  | —               | 684.95 kB | 690 kB   |

What the numbers say:

- **A map costs 50 kB of code** over core + scatter, of which d3-geo and topojson-client are
  about 12 kB (the GEO1 measurement below) and 4.6 kB is what a 3D globe needs up front (its
  viewport, camera and matrix, and the loaders of its lazy code); a world map at the default resolution then loads
  31 kB of data, 40 kB with lakes, rivers and US states.
- **The full bundle grew by 1.0 kB**, none of it map code: the Express functions `scatterGeo`,
  `lineGeo` and `choropleth` (0.61 kB; they build figures and import nothing from the geo
  package) and the runtime's additions for subplots like this one. The "Before" figure is the
  tree as it stood before the geo work; the 538.10 kB in the S2.14 section below was measured
  before later R3 trims.
- **1:50m data is over ADR-024's target**: 283 kB with all layers against 235 kB, because it is
  quantized on a 2e4 grid (1.1 km). The 1e4 grid the target was measured on is 236 kB but drops
  three small countries and puts small islands on a visible grid.
- **The keyboard chunk has 0.02 kB of headroom.** The runtime's hook that lets a trace word its
  own view-key announcement (GEO6) added 0.06 kB to it. CI measures about 0.3 % more than this
  machine, so the next addition to that chunk needs a trim or a ledger line.
- **A 3D globe (GEO8) loads on demand**: 11.6 kB of the geo package's own lazy code, and
  render's mesh chunk (10.7 kB), 3D-line chunk (9.8 kB) and picker chunk (about 6 kB). The
  pickers are a public export of render that 3D scenes import statically; a lazy chunk that
  imported `createPicker` the same way put them in the initial chunk of every map (5.7 kB), so
  render now also builds them as `dist/picker-lazy.js`, reached through `loadPicker()`.
- **Two corrections to how lazy chunks are counted** (`tests/bundle/size/bundle.ts`): a chunk the
  bundler emits for an `import()` that tree shaking removed is not counted, since it is never
  fetched (without this, the picker chunk showed up in the lazy size of apps that have no
  globe); and render's shared helper chunk no longer trips the "mixes a lazy part with code"
  check when the fill chunk is its only user (the runtime alone).
- The script-tag build has no maps yet (ADR-026 plans a third script).

## Geo candidates, measured for GEO1 (2026-10-03)

Backlog story GEO1 asks for the sizes of the candidate dependencies and basemap data of the
geographic charts before any of them is chosen. These are the numbers. **Nothing here ships yet,
no entry is added and no budget changes**; the ADRs that GEO1 produces decide what is used.

Measured by [`docs/spikes/scripts/geo-sizes.mjs`](../spikes/scripts/geo-sizes.mjs), which bundles
the way `bundle.ts` does (rolldown 1.2.9, tree-shaken, minified, then gzip level 9; brotli at
quality 11 beside it), from the copies in `examples/node_modules`: d3-geo 3.1.1,
d3-geo-projection 4.0.0, topojson-client 3.1.0, world-atlas 2.0.2 (Natural Earth 4.1.0 as
TopoJSON) and maplibre-gl 6.11.2. Local macOS run, Node 26.8.1.

```sh
node docs/spikes/scripts/geo-sizes.mjs                               # the tables below
node docs/spikes/scripts/geo-sizes.mjs --out <dir> --plotly --timing # + Plotly's files, timings
```

**Marginal** is what an entry adds to a bundle that already holds the d3 code Holochart ships: the
bundle of Holochart's d3 imports plus the entry, minus the bundle of those imports alone. Holochart
imports `color` from d3-color, `format` and `formatLocale` from d3-format, and `timeFormatLocale`
and `utcFormat` from d3-time-format (23.49 kB min, 8.39 kB gzip, with the d3-time they pull in).
d3-array is a dependency of core but no source file imports it, and none of it is in the bundles,
so the geo candidates share nothing with what is there: marginal and standalone sizes differ by
less than 0.1 kB gzip. Checked against the built packages: the first-step subset plus
topojson-client adds 11.64 kB gzip to `export *` of core and 11.92 kB to the full bundle.

### Code

| Entry                                                           | Min      | Gzip     | Brotli   | Marginal gzip |
| --------------------------------------------------------------- | -------- | -------- | -------- | ------------- |
| d3-array: what d3-geo uses (`Adder`, `merge`, `range`)          | 0.73 kB  | 0.47 kB  | 0.43 kB  | 0.35 kB       |
| d3-geo: whole module                                            | 36.80 kB | 13.30 kB | 11.87 kB | 13.24 kB      |
| d3-geo: one projection (`geoMercator`)                          | 16.54 kB | 6.52 kB  | 5.92 kB  | 6.45 kB       |
| d3-geo: first step (14 exports, no `geoPath`)                   | 28.22 kB | 10.62 kB | 9.53 kB  | 10.57 kB      |
| d3-geo: first step + `geoPath`                                  | 32.24 kB | 11.92 kB | 10.70 kB | 11.87 kB      |
| d3-geo: first step + every Plotly projection d3-geo has (15)    | 30.73 kB | 11.44 kB | 10.25 kB | 11.38 kB      |
| d3-geo-projection: whole module, with the d3-geo it needs       | 81.35 kB | 30.81 kB | 27.00 kB | 30.70 kB      |
| d3-geo-projection: the classic nine, with the d3-geo they need  | 19.91 kB | 8.07 kB  | 7.27 kB  | 7.99 kB       |
| d3-geo-projection: every Plotly projection d3-geo lacks (67), … | 46.42 kB | 18.90 kB | 16.74 kB | 18.84 kB      |
| topojson-client: whole module                                   | 6.86 kB  | 2.43 kB  | 2.20 kB  | 2.36 kB       |
| topojson-client: `feature` + `mesh`                             | 3.22 kB  | 1.27 kB  | 1.15 kB  | 1.20 kB       |
| topojson-client: `feature` + `mesh` + `merge`                   | 4.32 kB  | 1.58 kB  | 1.44 kB  | 1.51 kB       |

The first step is GEO2's: `geoEquirectangular`, `geoMercator`, `geoNaturalEarth1`,
`geoOrthographic`, `geoAlbersUsa`, `geoGraticule`, `geoInterpolate`, `geoDistance`, `geoArea`,
`geoCentroid`, `geoBounds`, `geoContains`, `geoStream` and `geoCircle`.

d3-geo tree-shakes, but most of it is the machinery every projection needs (rotation, antimeridian
and circle clipping, adaptive resampling, the stream transforms): one projection alone is 6.5 kB
gzip, half the module. After that a projection is cheap. The ten more that Plotly has and d3-geo
supplies add 0.8 kB together; `geoPath` adds 1.3 kB.

### Plotly's projections

`layout.geo.projection.type` in plotly.js 4.1.1 has 84 names (the keys of `projNames` in
`src/plots/geo/constants.js`), 82 distinct projections: `natural earth` and `natural earth1` are
one, as are `winkel tripel` and `winkel3`. d3-geo and d3-geo-projection cover all of them.

- **In d3-geo (16 names, 15 projections):** albers, albers usa, azimuthal equal area, azimuthal
  equidistant, conic conformal, conic equal area, conic equidistant, equal earth,
  equirectangular, gnomonic, mercator, natural earth, natural earth1, orthographic,
  stereographic, transverse mercator.
- **Need d3-geo-projection (68 names, 67 projections):** airy, aitoff, august, baker, bertin1953,
  boggs, bonne, bottomley, bromley, collignon, craig, craster, cylindrical equal area,
  cylindrical stereographic, eckert1 to eckert6, eisenlohr, fahey, foucaut, foucaut sinusoidal,
  ginzburg4, ginzburg5, ginzburg6, ginzburg8, ginzburg9, gringorten, gringorten quincuncial,
  guyou, hammer, hill, homolosine, hufnagel, hyperelliptical, kavrayskiy7, lagrange, larrivee,
  laskowski, loximuthal, miller, mollweide, mt flat polar parabolic, mt flat polar quartic,
  mt flat polar sinusoidal, natural earth2, nell hammer, nicolosi, patterson, peirce quincuncial,
  polyconic, rectangular polyconic, robinson, satellite, sinu mollweide, sinusoidal, times,
  van der grinten, van der grinten2 to van der grinten4, wagner4, wagner6, wiechel,
  winkel tripel, winkel3.

The "classic nine" are the ones Plotly 1.x had from d3-geo-projection: kavrayskiy7, miller,
robinson, eckert4, mollweide, hammer, winkel tripel, aitoff and sinusoidal.

What d3-geo-projection adds to a bundle that already holds "first step + every Plotly projection
d3-geo has":

| Added                                     | Min      | Gzip     | Brotli   |
| ----------------------------------------- | -------- | -------- | -------- |
| the classic nine                          | 4.13 kB  | 1.70 kB  | 1.51 kB  |
| every Plotly projection d3-geo lacks (67) | 30.71 kB | 12.40 kB | 10.84 kB |
| the whole module                          | 60.27 kB | 22.32 kB | 19.27 kB |

One projection at a time, each of the 67 adds between 0.07 kB (sinusoidal) and 1.23 kB (peirce
quincuncial) gzip, median 0.26 kB; 37 are under 0.3 kB and 15 are 0.5 kB or more. The heaviest
share their elliptic-function code (peirce quincuncial 1.23, gringorten quincuncial 1.13, guyou
1.09, gringorten 0.98, eisenlohr 0.89 kB), so the singles sum to 23.4 kB while all 67 together are
12.4 kB. The classic nine one by one: robinson 0.58, winkel tripel 0.53, aitoff 0.37, eckert4
0.23, mollweide 0.22, hammer 0.21, miller 0.12, kavrayskiy7 0.11, sinusoidal 0.07 kB. The script
prints the full list. d3-geo-projection tree-shakes cleanly: what Plotly does not use (the
interrupted, polyhedral and other projections, `geoProject`, `geoStitch`, `geoQuantize`) is the
other 9.9 kB of the module.

### Natural Earth basemap data (world-atlas)

| File                | Raw = minified JSON | Gzip      | Brotli    | As a chunk, object literal (min / gzip) | As a chunk, `JSON.parse` string (min / gzip) |
| ------------------- | ------------------- | --------- | --------- | --------------------------------------- | -------------------------------------------- |
| countries-110m.json | 107.76 kB           | 38.40 kB  | 32.97 kB  | 105.99 / 38.32 kB                       | 107.80 / 38.46 kB                            |
| land-110m.json      | 55.21 kB            | 20.70 kB  | 18.20 kB  | 55.21 / 20.74 kB                        | 55.25 / 20.78 kB                             |
| countries-50m.json  | 756.42 kB           | 230.10 kB | 205.59 kB | 754.01 / 229.71 kB                      | 756.46 / 230.16 kB                           |
| land-50m.json       | 545.53 kB           | 169.40 kB | 152.68 kB | 545.53 / 169.43 kB                      | 545.58 / 169.46 kB                           |

The files are already minified. As a lazy JS chunk the two forms are the same size within 0.2 %:
the object literal (what rolldown's own JSON import emits) saves the quotes around keys, the
`JSON.parse` string (what Vite emits for large JSON) gzips as well. `JSON.parse` evaluates about
twice as fast: countries-50m takes 18.0 ms as a literal, 8.6 ms as a `JSON.parse` chunk and 6.3 ms
as `JSON.parse` of fetched text; countries-110m 2.2, 1.2 and 0.9 ms (Node 26, median of 15, one
machine: indicative). Decoding every object with `feature` takes 3 ms at 50m.

Geometry after `topojson.feature`. Rings are closed, so a ring's vertex count includes the repeated
first point. All four files are quantized to a longitude step of 0.0036° (1e5 steps).

| File           | Object    | Arcs  | Arc points | Features | Polygons | Rings | Vertices |
| -------------- | --------- | ----- | ---------- | -------- | -------- | ----- | -------- |
| countries-110m | countries | 595   | 8,246      | 177      | 285      | 286   | 10,587   |
| countries-110m | land      | 595   | 8,246      | 1        | 124      | 125   | 5,127    |
| land-110m      | land      | 130   | 5,129      | 1        | 125      | 126   | 5,123    |
| countries-50m  | countries | 1,959 | 80,617     | 241      | 1,616    | 1,629 | 99,539   |
| countries-50m  | land      | 1,959 | 80,617     | 1        | 1,427    | 1,429 | 60,835   |
| land-50m       | land      | 1,425 | 60,635     | 1        | 1,419    | 1,421 | 60,629   |

**One file serves four layers.** `countries-*.json` already contains a `land` object (the merge of
the countries, sharing their arcs), so `land-*.json` is not needed and `topojson.merge` is not
either. Lines come from `mesh`:

| From           | Layer                                         | Lines | Vertices |
| -------------- | --------------------------------------------- | ----- | -------- |
| countries-110m | coastlines: `mesh(land)`                      | 125   | 5,127    |
| countries-110m | borders: `mesh(countries, (a, b) => a !== b)` | 159   | 2,807    |
| countries-50m  | coastlines                                    | 1,429 | 60,835   |
| countries-50m  | borders                                       | 187   | 19,439   |

So "a 50m world" is 60,835 vertices of land fill in 1,429 rings, 99,539 vertices of country fills
in 1,629 rings, 60,835 vertices of coastline and 19,439 of borders; the same at 110m is 5,127,
10,587, 5,127 and 2,807. Shipping countries-50m alone instead of countries-50m and land-50m saves
169.4 kB gzip; at 110m, 20.7 kB. The separate land files differ slightly from the merged land
(1,419 against 1,427 polygons at 50m), as they come from Natural Earth's physical layer.

Precision is the largest lever on the data. The same two files rounded to a step of 0.036° (1e4
steps, the grid of Plotly's older files; about 4 km at the equator) keep nearly every vertex:

| File                            | Minified JSON | Gzip      | Brotli    | Countries vertices | Land vertices |
| ------------------------------- | ------------- | --------- | --------- | ------------------ | ------------- |
| countries-110m, requantized 1e4 | 91.89 kB      | 28.41 kB  | 24.81 kB  | 10,584             | 5,126         |
| countries-50m, requantized 1e4  | 620.59 kB     | 136.26 kB | 116.50 kB | 98,651             | 60,271        |

What world-atlas lacks for GEO2's layers:

| GEO2 layer       | From world-atlas                                                                        |
| ---------------- | --------------------------------------------------------------------------------------- |
| `showland`       | yes: `land`                                                                             |
| `showcountries`  | yes: interior `mesh` of `countries`                                                     |
| `showcoastlines` | yes: `mesh` of `land`                                                                   |
| `showocean`      | no data needed: the projection's outline filled under the land                          |
| `showlakes`      | no                                                                                      |
| `showrivers`     | no                                                                                      |
| `showsubunits`   | no (no states or provinces; the `usa` scope and `locationmode: 'USA-states'` need them) |

Also: country ids are ISO 3166-1 numeric (`"716"`), not the ISO-3 codes `locationmode: 'ISO-3'`
joins on, and the only property is `name`, so a numeric-to-ISO-3 table is needed; three features
at 110m and five at 50m have no id (N. Cyprus, Somaliland, Kosovo; at 50m also Indian Ocean Ter.
and Siachen Glacier); 110m has 177 countries and 50m 241, so small states are missing at 110m;
there are no label points (Plotly's files carry a `ct` centroid per feature). world-atlas 2.0.2
packages Natural Earth 4.1.0 (2018). The package is ISC; Natural Earth states that its data is in
the public domain.

### Plotly's own topojson, for comparison

Downloaded by `--plotly` from `cdn.plot.ly` into the `--out` directory, not into the repository.
plotly.js 4 has two sets. `https://cdn.plot.ly/un/` is the default `topojsonURL` since the switch
to United Nations geodata for coastlines, countries, land and ocean, with Natural Earth for lakes,
rivers and subunits (built in the repo's `topojson/` directory; the npm package no longer contains
the files). `https://cdn.plot.ly/` holds the older files, built by `sane-topojson` from Natural
Earth 4.1.0, the same source as world-atlas. Every file has the seven objects `coastlines`,
`land`, `ocean`, `lakes`, `rivers`, `countries` and `subunits`; countries have ISO-3 ids and a
centroid, subunits a postal code and their country. `subunits` holds the US states at 110m (51
features) and the states of the USA, Canada, Australia and Brazil at 50m (100).

| File                           | Raw        | Gzip       | Brotli     | Lon step | Arcs  |
| ------------------------------ | ---------- | ---------- | ---------- | -------- | ----- |
| un/world_110m.json             | 285.05 kB  | 108.80 kB  | 92.62 kB   | 0.00036° | 1,521 |
| un/world_50m.json              | 1692.31 kB | 611.34 kB  | 499.26 kB  | 0.00036° | 9,010 |
| un/usa_110m.json               | 68.51 kB   | 23.33 kB   | 19.60 kB   | 0.0093°  | 743   |
| un/usa_50m.json                | 304.14 kB  | 97.05 kB   | 82.99 kB   | 0.0024°  | 1,721 |
| un, all 18 files (9 scopes)    | 4458.39 kB | 1511.04 kB | 1267.54 kB |          |       |
| older world_110m.json          | 136.64 kB  | 40.46 kB   | 34.59 kB   | 0.036°   | 1,040 |
| older world_50m.json           | 1100.03 kB | 232.74 kB  | 190.24 kB  | 0.036°   | 4,785 |
| older usa_110m.json            | 49.10 kB   | 16.13 kB   | 13.43 kB   | 0.013°   | 666   |
| older usa_50m.json             | 470.76 kB  | 147.19 kB  | 97.85 kB   | 0.013°   | 7,152 |
| older, all 14 files (7 scopes) | 3850.37 kB | 1069.77 kB | 776.70 kB  |          |       |

The older set has no `antarctica` or `oceania` files (HTTP 403). The continent scopes both sets
have (africa, asia, europe, north-america, south-america) are 8 to 27 kB gzip at 110m and 39 to
335 kB at 50m; the script prints every file with its objects.

What a layer costs, from the older world files (one object and the arcs it uses; layers share
arcs, so the rows sum to more than the file):

| Layer      | 110m: features | 110m: vertices | 110m: gzip | 50m: features | 50m: vertices | 50m: gzip |
| ---------- | -------------- | -------------- | ---------- | ------------- | ------------- | --------- |
| countries  | 177            | 10,583         | 29.52 kB   | 241           | 98,354        | 140.80 kB |
| land       | 127            | 5,126          | 16.81 kB   | 1,420         | 59,859        | 104.81 kB |
| coastlines | 134            | 5,127          | 16.85 kB   | 1,428         | 59,896        | 105.16 kB |
| ocean      | 2              | 5,118          | 16.72 kB   | 1             | 59,843        | 103.77 kB |
| lakes      | 25             | 475            | 1.80 kB    | 275           | 12,376        | 18.92 kB  |
| rivers     | 13             | 1,145          | 3.21 kB    | 461           | 25,523        | 47.20 kB  |
| subunits   | 51             | 2,169          | 5.68 kB    | 100           | 34,001        | 49.72 kB  |
| whole file |                |                | 40.46 kB   |               |               | 232.74 kB |

Plotly's older `world_110m.json` holds all seven layers in 40.5 kB gzip, 2 kB more than
world-atlas's countries-110m with two, and `world_50m.json` in 232.7 kB against 230.1 kB, because
of the coarser grid. The UN world files use a grid ten times finer than world-atlas and are 2.6 to
2.7 times the size of the older ones.

License and attribution, as far as the files and the repository say: the files carry no license
or attribution field (their keys are `type`, `objects`, `arcs`, `transform`, `bbox`). plotly.js is
MIT, and its changelog names the sources, but `topojson/` has no README or license of its own and
states no terms for the UN geodata; the UN geoportal that `topojson/config.mjs` downloads from did
not resolve from this machine, so its terms are unread. `sane-topojson` is MIT and its data is
Natural Earth. The UN terms have to be read before the `un/` files could be redistributed; the
older files and world-atlas rest on Natural Earth alone.

### maplibre-gl 6.11.2

Since 6.13 the main module and the worker no longer share a file
([#8621](https://github.com/maplibre/maplibre-gl-js/issues/8621): a stale cached worker crashed the
map after an upgrade). In 6.23.1 they are 270 kB and 144 kB gzip, so a page with a map downloads
about 414 kB of MapLibre JavaScript instead of 302.5 kB. The table is for 6.11.2.

| What                                                   | Min        | Gzip      | Brotli    |
| ------------------------------------------------------ | ---------- | --------- | --------- |
| `dist/maplibre-gl.mjs` (as shipped)                    | 590.23 kB  | 149.48 kB | 126.41 kB |
| `dist/maplibre-gl-shared.mjs` (as shipped)             | 515.92 kB  | 146.90 kB | 120.87 kB |
| `dist/maplibre-gl-worker.mjs` (as shipped)             | 19.13 kB   | 6.11 kB   | 5.49 kB   |
| `dist/maplibre-gl.css` (as shipped)                    | 83.31 kB   | 10.49 kB  | 8.61 kB   |
| bundled: `export *` (main + shared)                    | 1066.70 kB | 281.92 kB | 231.71 kB |
| bundled: `Map` only                                    | 1019.39 kB | 270.99 kB | 222.80 kB |
| bundled: `LngLat` only                                 | 376.72 kB  | 105.41 kB | 87.70 kB  |
| bundled: the worker as its own entry (worker + shared) | 510.00 kB  | 144.26 kB | 118.92 kB |

A page with a map downloads the main module, the shared module and the worker: 302.5 kB gzip of
JavaScript as shipped, plus 10.5 kB of CSS. That is more than half of Holochart's full ESM bundle
(538 kB). It does not tree-shake in any useful way: importing only `Map` saves 4 %, and importing
only `LngLat`, a class of two numbers, still costs 105 kB. The package ships prebundled, minified
files, so a bundler has little to work with.

The worker needs attention in a bundled app. The main module builds the worker's URL at run time
from `import.meta.url` and a file name chosen at run time, which rolldown does not follow: the
bundle of `export *` contains no worker. The app has to serve `maplibre-gl-worker.mjs` and
`maplibre-gl-shared.mjs` beside its bundle or point MapLibre at them (`setWorkerUrl`). Served as
the shipped files, page and worker fetch the shared module from one URL. Bundled as a separate
worker entry, the worker carries its own copy of nearly all the shared code (144 kB gzip), 426 kB
gzip in total. Also, the package's `sideEffects` field lists only its CSS and `src/`, so a module
that merely imports the worker file gets nothing (rolldown drops it, 0 bytes); the worker has to
be an entry.

### What `traces-geo` would add

Dependencies only, marginal over the d3 code Holochart ships; Holochart's own geo code comes on
top. Data rows use the `JSON.parse` chunk.

| What                                                            | Min       | Gzip      | Brotli    |
| --------------------------------------------------------------- | --------- | --------- | --------- |
| d3-geo first step + topojson-client (`feature`, `mesh`)         | 31.76 kB  | 11.69 kB  | 10.32 kB  |
| … with every Plotly projection d3-geo has (15)                  | 34.30 kB  | 12.50 kB  | 11.16 kB  |
| … with every Plotly projection (82), d3-geo-projection included | 65.13 kB  | 24.98 kB  | 22.00 kB  |
| first step + topojson-client + countries-110m chunk             | 139.56 kB | 50.15 kB  | 43.32 kB  |
| first step + topojson-client + countries-50m chunk              | 788.22 kB | 241.84 kB | 215.47 kB |
| first step + topojson-client + both chunks                      | 896.03 kB | 280.31 kB | 248.47 kB |

What the numbers say:

- The code is small and the data is not. The dependencies of a first geo subplot are 11.7 kB
  gzip, and every projection Plotly has brings them to 25.0 kB. One 110m basemap is 38 kB and one
  50m basemap 230 kB, 3 and 20 times the first-step code.
- For scale: the full ESM bundle is at 538.10 kB with a budget of 540 kB and a ceiling of 560 kB.
  The first-step dependencies alone are six times its budget headroom and more than half of
  what is left under the ceiling, before any Holochart code.
- "Every projection Plotly has" costs 13.3 kB gzip more than the first step: 0.8 kB for the ten
  others in d3-geo and 12.4 kB for the 67 from d3-geo-projection. The classic nine are 1.7 kB.
- One countries file per resolution is enough for land, countries, coastlines and borders. Lakes,
  rivers and subunits are not in world-atlas; in Plotly's older files they cost about 11 kB gzip
  at 110m and 116 kB at 50m (layer by layer, above).
- A coarser grid takes countries-50m from 230 to 136 kB gzip and countries-110m from 38 to 28 kB
  with the same vertices.
- d3-geo-projection and topojson-client list `commander` among their dependencies (for their
  command-line tools). It is not bundled, but it is installed with them.

## Sizes after S2.14: keyboard and screen-reader coverage (ship wave R3, 2026-10-03)

S2.14 adds keyboard stops for every chart family, keyboard orbit of 3D scenes and descriptions of
the remaining 3D traces. The full bundle had 2.4 kB of headroom locally (537.58 of 540 kB) and the
script-tag build 4.2 kB, so the code is lazy: each trace package has one accessibility chunk
(`dist/a11y-*.js`, the new row), loaded on a chart's first keyboard focus; the 3D chunk also loads
after the first description of a 3D trace, and now holds the descriptions of `scatter3d` and
`surface` too. The chunks import nothing. Their loaders (`a11y-loader.ts`) hand them the functions
they need, because a lazy chunk that imports from its package makes a bundler split the modules
they share into chunks of their own, whose import and export lists cost more than the code (the
first version, with imports, added 4.2 kB to the full bundle's initial chunk; this one 0.5 kB),
and because a bundle with one trace of a package would otherwise keep the other traces' hover code.

The 2D script (`holochart.iife.min.js`) inlines every lazy chunk, and the 2D packages' chunks
(about 2.9 kB) do not fit its budget, so its build replaces their loaders with no-ops
(`scriptWithoutTraceA11yPlugin` in `packages/holochart/tsdown.config.ts`): in the script-tag build
those families are not keyboard navigable yet. The 3D add-on carries the 3D chunk. Measured with
`pnpm size` locally.

| Entry                                      | Before    | After     | Budget |
| ------------------------------------------ | --------- | --------- | ------ |
| partial: core + scatter                    | 156.06 kB | 156.32 kB | 157 kB |
| partial: basic                             | 247.73 kB | 247.95 kB | 250 kB |
| keyboard navigation and legend keys (lazy) | 5.13 kB   | 5.42 kB   | 5.5 kB |
| full, ESM                                  | 537.58 kB | 538.10 kB | 540 kB |
| trace keyboard stops and 3D descriptions   | —         | 4.10 kB   | 4.6 kB |
| IIFE (2D, includes three)                  | 685.77 kB | 686.64 kB | 690 kB |
| 3D add-on IIFE                             | 110.57 kB | 111.54 kB | 115 kB |

## Sizes after M6 (waves 1–3, 2026-09-30)

M6 waves 1–3 add the 3D traces (scatter3d, surface, mesh3d, cone, streamtube, isosurface, volume,
bar3d), Express `scatter3d`/`line3d`, and the 2.5D view (`layout.view3d`) with extrusion (`depth`
on bar, pie, funnel, waterfall, heatmap, area, treemap and icicle). The 2.5D code is a lazy chunk
of the full bundle; in the script-tag build it ships in the 3D add-on, including the 2.5D view
component's view, so the 2D script keeps only the component's schema and loader. The 3D add-on
budget was raised by decision (81 → 105 → 115 kB). Measured with `pnpm size` locally.

| Entry                               | After M6 wave 0 | After M6  | Budget      |
| ----------------------------------- | --------------- | --------- | ----------- |
| partial: basic                      | 245.4 kB        | 245.75 kB | 248 kB      |
| full, ESM                           | 468.53 kB       | 536.68 kB | 540 kB      |
| IIFE (2D, includes three)           | 681.45 kB       | 684.88 kB | 690 kB      |
| 3D add-on IIFE                      | 30.83 kB        | 110.45 kB | 34 → 115 kB |
| 2.5D view and extrusion (lazy, new) | —               | 12.53 kB  | 13.5 kB     |
| 2.5D view component (lazy, new)     | —               | 2.43 kB   | 2.7 kB      |

## Sizes after M6 wave 0: the script-tag split (2026-09-29)

M6 wave 0 adds the 3D scene subplot (`traces-3d`) and render's lazily loaded 3D chunks (mesh,
lighting and materials; 3D lines, sprites and spheres). The IIFE inlined all of it and reached
708.8 kB against its 690 kB budget, and the 3D traces of waves 1–3 add more, so the script-tag
build was split by decision into the 2D script and a 3D add-on (above). The full ESM budget was
raised to 540 kB for M6 by decision. Measured with `pnpm size` locally (macOS; CI measures about
0.3–0.5% more).

| Entry                       | Before the split   | After     | Budget       |
| --------------------------- | ------------------ | --------- | ------------ |
| full, ESM                   | 468.53 kB          | 468.53 kB | 475 → 540 kB |
| IIFE (2D, includes three)   | 708.8 kB (with 3D) | 681.45 kB | 690 kB       |
| 3D add-on IIFE              | —                  | 30.83 kB  | 34 kB        |
| 3D mesh primitive (lazy)    | 10.6 kB            | 10.6 kB   | 11.7 kB      |
| 3D lines and markers (lazy) | 9.71 kB            | 9.71 kB   | 10.7 kB      |

The 2D script without the shared three.js classes would be 677.65 kB (the pre-M6 size plus M6
wave 0's 2D changes); sharing them costs 3.8 kB. The two scripts together (712.3 kB) are 3.5 kB
more than the single script was.

## Sizes after M5 wave 2 (2026-09-28)

M5 wave 2 adds keyboard access (E6.5, E17.4: navigating the data and the legend; the code is two
lazy chunks of `basic`, loaded on the chart's first focus and with the first legend of an
interactive chart), touch and pen input through one Pointer Events pipeline (E6.6), focus
handling and the carry-forward fixes. Measured with `pnpm size` locally (macOS) at the wave 2
merge, and again with M5 wave 3's legends (multiple legends, scrolling: a new 1.62 kB lazy chunk),
P1 parity work and `supplyDefaults` fixes in. CI (Linux) measures about 0.3% (basic) to 0.5%
(IIFE) more, and CI is the reference: the estimate column applies the ratios measured after M4
wave 2 (core + scatter +0.38%, basic +0.32%, full +0.36%, IIFE +0.51%) to the wave 3 numbers.

| Entry                           | Wave 1    | Wave 2    | Wave 3 (in progress) | Est. CI (wave 3) | Budget |
| ------------------------------- | --------- | --------- | -------------------- | ---------------- | ------ |
| partial: core + scatter         | 151.63 kB | 152.83 kB | 153.35 kB            | ≈ 153.9 kB       | 157 kB |
| partial: basic                  | 240.93 kB | 242.62 kB | 244.50 kB            | ≈ 245.3 kB       | 248 kB |
| full, ESM                       | 450.25 kB | 453.24 kB | 456.33 kB            | ≈ 458.0 kB       | 475 kB |
| IIFE (includes three)           | 664.85 kB | 671.96 kB | 676.59 kB            | ≈ 680.0 kB       | 690 kB |
| keyboard and legend keys (lazy) | —         | 5.03 kB   | 5.13 kB              |                  | 5.5 kB |
| legend scrolling (lazy)         | —         | —         | 1.62 kB              |                  | 1.8 kB |
| chart summaries and table       | 5.24 kB   | 5.24 kB   | 5.24 kB              |                  | 5.8 kB |
| sankey flow particles           | 3.21 kB   | 3.21 kB   | 3.21 kB              |                  | 3.6 kB |

Headroom on CI (estimated, wave 3): ~3.1 kB for core + scatter, ~2.7 kB for `basic`, ~17 kB for
the full bundle and ~10 kB for the IIFE; `basic` is now the tightest budget. Other lazy rows: text
engine 46.62 kB, fill 8.88 kB, controls views 14.55 kB, pattern fills 2.00 kB, style rules
3.62 kB. The wave 3 `supplyDefaults` fixes from the nightly property run (match-group range
breaks, range slider thumbnail ranges, scaled font sizes) account for about 0.2 kB of each entry
that includes core.

## Sizes after M5 wave 1 (2026-09-28)

M5 adds `traces-hier` (sunburst, sankey, treemap, icicle) and Express's hierarchy functions to
the full bundle, and accessibility (summaries, data table), locales plumbing and sankey flow
particles. Heavy parts are lazy chunks in the ESM build; the IIFE inlines them.

| Entry                     | Local (macOS) | Est. CI (+0.3%) | Budget       |
| ------------------------- | ------------- | --------------- | ------------ |
| partial: core + scatter   | 151.63 kB     | ≈ 152.1 kB      | 153 → 157 kB |
| partial: basic            | 240.93 kB     | ≈ 241.6 kB      | 242 → 248 kB |
| full, ESM                 | 450.25 kB     | ≈ 451.6 kB      | 450 → 475 kB |
| IIFE (includes three)     | 664.85 kB     | ≈ 666.8 kB      | 650 → 690 kB |
| chart summaries and table | 5.24 kB       |                 | 5.8 kB       |
| sankey flow particles     | 3.21 kB       |                 | 3.6 kB       |

IIFE growth in wave 1: treemap/icicle ~8.2 kB, accessibility ~7.2 kB (its lazy chunks inlined),
sankey flow ~4.7 kB, Express hierarchy ~1.4 kB. The budgets were raised for all of M5 by decision,
leaving room for wave 2's keyboard, touch and focus handling in `basic`.

## Sizes after M4 wave 2 (2026-09-28)

The M4 trace types (`traces-sci`, `traces-finance`) sit outside `basic`; what reached `basic` in
waves 1 and 2 is plumbing: pattern hooks in the rect, arc and fill primitives and bar, pie and
scatter (the pattern code itself is a 2.0 kB lazy chunk), funnel axis defaults, legend `parts`
glyphs, hover `extraText`, template entries.

| Entry                   | CI (Linux) | Local (macOS) | Budget       |
| ----------------------- | ---------- | ------------- | ------------ |
| partial: core + scatter | 149.67 kB  | 149.10 kB     | 153 kB       |
| partial: basic          | 238.60 kB  | 237.84 kB     | 238 → 242 kB |
| full, ESM               | 408.90 kB  | 407.42 kB     | 450 kB       |
| IIFE (includes three)   | 616.64 kB  | 613.52 kB     | 650 kB       |
| pattern fills (lazy)    | 2.02 kB    | 2.00 kB       | 2.25 kB      |

**CI is the reference.** The same tree measures about 0.3% larger on CI than in a local macOS run
(gzip output differs between the environments), so a local result within ~1 kB of a budget can
still fail CI. `basic` was raised to 242 kB by decision after it failed CI at 238.60 kB.

## Sizes after M4 wave 0 (2026-09-27)

Style rules and functions (E8.5, E8.6), custom marker symbols and image sprites (E8.11), line
level of detail (E16.2), and the M3 carry-forward (legend group titles, bar periods, overlay grid
order). Each workstream put its heavy code in a lazy chunk; what stays in the initial chunks is the
glue that decides to load it, plus the carry-forward fixes.

| Entry                                 | Before (M3 wave 3) | After     | Change   | Budget       |
| ------------------------------------- | ------------------ | --------- | -------- | ------------ |
| partial: core + scatter               | 145.90 kB          | 148.04 kB | +2.14 kB | 153 kB       |
| partial: basic                        | 232.78 kB          | 235.74 kB | +2.96 kB | 234 → 238 kB |
| full, ESM                             | 339.04 kB          | 342.40 kB | +3.36 kB | 450 kB       |
| IIFE (includes three)                 | 535.69 kB          | 546.99 kB | +11.3 kB | 650 kB       |
| line level of detail (lazy, new)      | —                  | 2.08 kB   | new      | 2.3 kB       |
| custom markers and images (lazy, new) | —                  | 3.55 kB   | new      | 3.9 kB       |
| style rules and functions (lazy, new) | —                  | 3.6 kB    | new      | 4 kB         |

The `basic` budget was raised to 238 kB by decision instead of trimming further: the new trace
types of M4 go into new packages (`traces-sci`, `traces-finance`) outside `basic`. The IIFE
inlines the lazy chunks, hence its larger step.

## Sizes after M3 wave 3: Express (2026-09-25)

Measured on the M3 wave 3 working tree before and after the Express package (plan E23.1–E23.4,
E10.7, E10.8) and the legend's room for facet labels landed, everything else equal. Initial
sizes; the lazy chunks are unchanged.

| Entry                        | Before    | After     | Change   | Budget |
| ---------------------------- | --------- | --------- | -------- | ------ |
| `@mk7s/holochart-core`       | 69.67 kB  | 69.69 kB  | +0.02 kB | —      |
| `@mk7s/holochart-components` | 107.99 kB | 108.08 kB | +0.09 kB | —      |
| `@mk7s/holochart-express`    | —         | 106.48 kB | new      | —      |
| partial: core + scatter      | 145.90 kB | 145.90 kB | 0        | 153 kB |
| partial: basic               | 232.65 kB | 232.78 kB | +0.13 kB | 234 kB |
| full, ESM                    | 326.12 kB | 339.04 kB | +12.9 kB | 450 kB |
| IIFE (includes three)        | 522.51 kB | 535.69 kB | +13.2 kB | 650 kB |

The full bundle now includes Express as a namespace (`export * as express from
'@mk7s/holochart-express'`; `Holochart.express` in the IIFE), because its `scatter`, `strip`,
`timeline`, `box`, … share their names with the trace modules and helpers the bundle exports.
Express adds about **12.8 kB** to the full bundle and 13 kB to the IIFE: the table model and CSV
parser, the grouping engine, facet grids, animation controls, the 16 functions, the KDE and
`ff.distplot`; ESM apps that never touch `express` tree-shake it away. The package row
(106.43 kB) is mostly the runtime and core it imports (`newPlot` for its render-into-an-element
overload, the registry for the default template's colors); an app that draws charts has those
already. The other entries grow by the legend's room for top-row subplot titles and facet labels
(components) and `FACET_LABEL_NAME` (core); `basic` now uses 99.5% of its budget (1.22 kB left).

## Sizes after M3 wave 3 transitions and animation (2026-09-25)

Measured on the M3 wave 3 working tree before and after transitions, frames and `animate` (E7.3,
E7.4) landed, everything else equal. Initial sizes; the text engine, fill, controls and font
chunks are unchanged.

| Entry                          | Before    | After     | Change   | Animation (lazy) | Budget |
| ------------------------------ | --------- | --------- | -------- | ---------------- | ------ |
| `@mk7s/holochart-runtime`      | 92.10 kB  | 93.69 kB  | +1.59 kB | 5.81 kB          | —      |
| `@mk7s/holochart-components`   | 107.99 kB | 107.99 kB | 0        | 5.81 kB          | —      |
| `@mk7s/holochart-traces-basic` | 118.53 kB | 118.58 kB | +0.05 kB | 5.81 kB          | —      |
| partial: core + scatter        | 145.51 kB | 145.90 kB | +0.39 kB | 5.81 kB          | 153 kB |
| animation (lazy, new)          | —         | 5.81 kB   | new      | —                | 6.4 kB |
| partial: basic                 | 232.17 kB | 232.65 kB | +0.48 kB | 5.81 kB          | 234 kB |
| full, ESM                      | 325.63 kB | 326.12 kB | +0.49 kB | 5.81 kB          | 450 kB |
| IIFE (includes three)          | 517.24 kB | 522.51 kB | +5.27 kB | inlined          | 650 kB |

What the entry gains: the `addFrames` / `deleteFrames` / `animate` methods and functional
wrappers, the chart's hooks for the lazily loaded code (the `react` branch for
`layout.transition`, `fullLayout._currentFrame`, in-between runs without validation), and longer
`animatable` lists on scatter and bar. `basic` now uses 99.4% of its budget (1.35 kB left). The
runtime package on its own grows more because the animation chunk mixes colors with render's
`mixColors` (OKLab), which a runtime without traces didn't include before; every entry with traces
already has it.

## Sizes after M3 wave 2 (2026-09-25)

Measured on the M3 wave 2 working tree before and after the controls' views were made lazy
(E21.6), everything else equal. Initial sizes; Lazy, Fill and the fonts (346.61 kB, four faces)
are unchanged for every entry.

| Entry                          | Before         | After     | Change    | Controls (lazy) | Budget   |
| ------------------------------ | -------------- | --------- | --------- | --------------- | -------- |
| `@mk7s/holochart-core`         | 69.67 kB       | 69.67 kB  | 0         | —               | —        |
| `@mk7s/holochart-render`       | 69.85 kB       | 69.85 kB  | 0         | —               | —        |
| `@mk7s/holochart-runtime`      | 92.10 kB       | 92.10 kB  | 0         | —               | —        |
| `@mk7s/holochart-components`   | 117.19 kB      | 107.99 kB | −9.20 kB  | 14.35 kB        | —        |
| `@mk7s/holochart-traces-basic` | 118.53 kB      | 118.53 kB | 0         | —               | —        |
| `@mk7s/holochart-traces-stats` | 160.25 kB      | 160.25 kB | 0         | —               | —        |
| `@mk7s/holochart-themes`       | 9.41 kB        | 9.41 kB   | 0         | —               | —        |
| partial: core + scatter        | 145.51 kB      | 145.51 kB | 0         | —               | 153 kB   |
| text engine (lazy)             | 46.62 kB       | 46.62 kB  | 0         | —               | 49 kB    |
| fill primitive (lazy)          | 8.52 kB        | 8.52 kB   | 0         | —               | 9.4 kB   |
| font faces (lazy, each)        | 85.75–88.59 kB | unchanged | 0         | —               | 95–98 kB |
| partial: basic                 | 243.45 kB      | 232.17 kB | −11.28 kB | 14.49 kB        | 234 kB   |
| controls views (lazy, new)     | —              | 14.49 kB  | new       | —               | 16 kB    |
| full, ESM                      | 336.52 kB      | 325.63 kB | −10.89 kB | 14.48 kB        | 450 kB   |
| IIFE (includes three)          | 514.70 kB      | 517.24 kB | +2.54 kB  | inlined         | 650 kB   |

`basic` was 9.45 kB over its budget and now uses 99.2% of it (1.83 kB left); the controls row's
budget is measured + ~10%. The chunks compress separately, so moving 14.5 kB of lazy code takes
11.3 kB out of `basic`. What stays in the entry for these components: their schemas and defaults
(~3.8 kB gzipped on their own for menus and sliders), the layout and margin code, the component
wiring and the lazy loader (~0.9 kB). The IIFE grows because rolldown wraps the inlined views, and
the entry modules they import, as lazily initialized modules. View-only code left in modules the
entry needs, a few hundred bytes: `shared/dom.ts`'s `applyDomFont`, `nextFrame` and `uniqueDomId`
(the module is shared with the modebar), and the placement functions in the menus', sliders' and
range selector's `layout.ts`.

## Sizes after M3 wave 0 (2026-09-24)

Measured on `main` (b4e5d00) plus the E21.6 trims only (below); the rest of M3 wave 0 moves these
numbers too, so re-run `pnpm size` for the merged tree. Initial download per entry. Lazy chunks
are listed separately: the text engine (loaded the first time a chart draws text; the export code
rides in the same lazy chunk), the fill chunk (the first time a chart draws a fill), and the
default font's faces (the regular face with the first text; bold and italic only when used).
Charts without text or fills load none of them. The last column is the M2 wave 2 initial size,
measured the same way on `main`.

| Entry                          | Initial   | Lazy     | Fill    | Budget | M2 wave 2 |
| ------------------------------ | --------- | -------- | ------- | ------ | --------- |
| `@mk7s/holochart-core`         | 61.65 kB  | —        | —       | —      | 61.65 kB  |
| `@mk7s/holochart-render`       | 63.68 kB  | 45.73 kB | 5.60 kB | —      | 61.49 kB  |
| `@mk7s/holochart-runtime`      | 74.59 kB  | 1.03 kB  | —       | —      | 74.66 kB  |
| `@mk7s/holochart-components`   | 94.00 kB  | 45.73 kB | 8.52 kB | —      | 101.97 kB |
| `@mk7s/holochart-traces-basic` | 114.59 kB | 45.73 kB | 8.52 kB | —      | 122.62 kB |
| `@mk7s/holochart-themes`       | 8.52 kB   | —        | —       | —      | 8.61 kB   |
| partial: core + scatter        | 129.99 kB | 46.62 kB | 8.52 kB | 153 kB | 139.02 kB |
| text engine (lazy)             | 46.62 kB  | —        | —       | 49 kB  | 46.62 kB  |
| fill primitive (lazy)          | 8.52 kB   | —        | —       | 9.4 kB | —         |
| partial: basic                 | 205.75 kB | 46.62 kB | 8.52 kB | 234 kB | 213.41 kB |
| full, ESM                      | 240.16 kB | 46.62 kB | 5.59 kB | 450 kB | 239.56 kB |
| IIFE (includes three)          | 418.06 kB | inlined  | inlined | 650 kB | 417.46 kB |

The fill row's budget is measured + ~10%; the other budgets are unchanged (core + scatter now uses
85% of its budget, basic 88%).

Wave 2 added rich text (~3.7 kB of core + scatter, ~5 kB of basic), the accessible description
and lazy export path (~3 kB / ~5 kB), and to `basic` only the `table` trace (~6.5 kB) and the
`timeline()` helper (~1 kB).

| Default font face (lazy)   | Size     | Budget |
| -------------------------- | -------- | ------ |
| TeX Gyre Heros regular     | 85.75 kB | 95 kB  |
| TeX Gyre Heros bold        | 86.03 kB | 95 kB  |
| TeX Gyre Heros italic      | 88.59 kB | 98 kB  |
| TeX Gyre Heros bold italic | 86.23 kB | 95 kB  |

The default look (ADR-021) added the `holochart` template to core and its registration to the
runtime (~1 kB), and the font loader (~0.7 kB). The IIFE loads `fonts/*.otf` shipped next to it
instead of inlining them.

Wave 1 added area fills (the fill primitive and exact-fill code, ~12 kB of core + scatter), fonts
and colorscale interpolation, grid and domain placement, pie (~10 kB of basic), shapes and images
(~10 kB), and the themes and color data (~8 kB; scatter-only bundles ship only the plotly.js
colorscales, the rest arrive with `registerBuiltinColors()`). By decision, the budgets were raised
to about 10% above the measured sizes (142 / 212 kB); E21.6 (M3 wave 0, below) split the fill code
out, so charts without fills don't load it.

History: the partial budgets started at 90 kB and 150 kB, set before the SDF text engine's weight
was known. They were raised to measured + 10% in M1 (165 / 200 kB after wave 2, `basic` 215 kB
after wave 3) by decision, then tightened to measured + ~10% (120 / 170 kB) after the diet below,
raised to measured + ~10% (142 / 212 kB) after M2 wave 1, and to 153 / 234 kB after M2 wave 2
(rich text, table, accessibility and export), both by decision.

Splitting the text engine out costs about 1.8 kB in total (two chunks compress separately, and the
loader adds a little code), and the IIFE about 3.3 kB (the inlined engine is wrapped as a lazily
initialized module). `preloadTextEngine()` from `@mk7s/holochart-render` starts the download early.

## Default font (2026-09-23, M2 default look)

Measured on the working tree with the new default look in progress (core and themes numbers are
still moving, so the table above is not refreshed yet):

| Lazy chunk (core + scatter) | min+gz   | Budget |
| --------------------------- | -------- | ------ |
| TeX Gyre Heros Regular      | 85.75 kB | 95 kB  |
| TeX Gyre Heros Bold         | 86.03 kB | 95 kB  |
| TeX Gyre Heros Italic       | 88.59 kB | 98 kB  |
| TeX Gyre Heros Bold Italic  | 86.23 kB | 95 kB  |
| all four (the Fonts column) | 346.6 kB | —      |

The face loader, the `data:`→`blob:` conversion and the face matching add about 0.7 kB to the
initial chunk of anything that draws text (render's text exports: 10.9 → 11.6 kB), and replace
the troika CDN fallback faces the metrics oracle registered before. The IIFE grows by the same
code only; its four `.otf` files (133–139 kB each, uncompressed) are separate downloads. The text
engine chunk is unchanged (45.73 kB).

## Diet

Plan E21.5. Three steps: lazy-load the text engine (above), strip schema descriptions from
production builds, and audit tree-shaking.

**Descriptions** ([ADR-020](../adr/020-strip-schema-descriptions.md)). A rolldown plugin
(`scripts/build/strip-descriptions.ts`) blanks the `description` of every `attr.*()` call, and the
argument of helpers such as `fontSchema('…')`, in `dist/index.js` and the IIFE (about 470
strings). Core, runtime, components and traces-basic also ship `dist/index.development.js` with
descriptions, under the `development` export condition. Sources, the docs attribute reference
(byte-identical), TypeDoc, vitest and the JSDoc in `index.d.ts` keep them.
`tests/build/strip-descriptions.test.ts` checks the output. Measured on the same tree, built with
`HOLOCHART_KEEP_DESCRIPTIONS=1` (before) and without (after):

| Entry                          | Before    | After     | Change           |
| ------------------------------ | --------- | --------- | ---------------- |
| `@mk7s/holochart-core`         | 49.14 kB  | 42.92 kB  | −6.23 kB (−13%)  |
| `@mk7s/holochart-runtime`      | 70.62 kB  | 63.98 kB  | −6.64 kB (−9%)   |
| `@mk7s/holochart-components`   | 87.72 kB  | 79.24 kB  | −8.48 kB (−10%)  |
| `@mk7s/holochart-traces-basic` | 89.46 kB  | 78.26 kB  | −11.20 kB (−13%) |
| partial: core + scatter        | 118.83 kB | 107.90 kB | −10.93 kB (−9%)  |
| partial: basic                 | 167.82 kB | 154.09 kB | −13.74 kB (−8%)  |
| full, ESM                      | 183.75 kB | 170.04 kB | −13.71 kB (−7%)  |
| IIFE (includes three)          | 359.19 kB | 345.33 kB | −13.86 kB (−4%)  |

Initial sizes; the lazy text engine (44.17 kB) and render (53.02 kB) are unchanged. After both
steps the partial budgets were tightened to 120 / 170 kB (measured + ~10%).

**Tree-shaking audit** (core + scatter, per-module sizes from a source build). No component and
no unused render primitive is included: from render only markers, lines, text, the render root,
the point index (flatbush) and the colorscale LUT, all used by scatter or hover; every package is
`sideEffects: false` and there are no registries that import everything. Findings:

- Fixed in E21.6 (below). The bar schema (`barAttributes`, `barLayoutAttributes`) survives in the
  scatter partial, about 0.13–0.18 kB: each package's `dist/index.js` is one file, and top-level `attr.*()` calls and an
  object spread look side-effectful to the app's bundler. Left as is: `/* @__PURE__ */` on those
  declarations saves 0.13 kB; one output file per module (tsdown `unbundle`) saves 0.18 kB for
  every such case but changes the published layout (ADR-015).
- `Chart#toJSON` is a class method, so every chart bundles `core/serialize` and `runtime/json.ts`
  (2.3 kB). Making it a separate `chartToJSON()` export is an API decision. Decided in wave R3:
  the method is gone and `chartToJSON(chart)` is the only way to serialize.
- Fixed in E21.6 by loading the fill code lazily (below). In `basic`, annotations draw boxes and
  arrowheads with the fill primitive, which pulls in earcut
  and the self-intersection code (`fill-arrangement.ts`): 7.4 kB, of which the arrangement is
  2.6 kB. Annotation shapes are simple polygons; a cheaper path would recover most of it.

## Trims (plan E21.6, M3 wave 0)

Measured on `main` plus these changes only, step by step (the measurement bundles gzipped at level
9; size-limit's numbers differ by a few bytes):

| Entry                          | Schema leaks | Fill split (initial) | Fill (lazy) |
| ------------------------------ | -----------: | -------------------: | ----------: |
| partial: core + scatter        |     −1.41 kB |             −7.63 kB |    +8.52 kB |
| partial: basic                 |     −0.07 kB |             −7.59 kB |    +8.52 kB |
| `@mk7s/holochart-traces-basic` |     −0.11 kB |             −7.92 kB |    +8.52 kB |
| `@mk7s/holochart-components`   |     −0.09 kB |             −7.88 kB |    +8.52 kB |
| `@mk7s/holochart-render`       |         0 kB |             +2.19 kB |    +5.60 kB |
| full, ESM                      |     +0.02 kB |             +0.58 kB |    +5.59 kB |

**Fill split.** Described under Budgets: scatter fills, shapes and annotations draw through
`LazyFillPrimitive`, which loads `fill-lazy` on first use. Its `object` is the fill's mesh from
the start (a hidden placeholder the fill primitive draws into once loaded), so callers keep
setting `renderOrder` on it and `getTraceObjects()` returns the same kind of object. Entries that
keep the public fill exports (render's `export *`, the full bundle's `render` namespace) grow: they
keep their copy and gain the loader, and the fill chunk's imports from render's `index.js` make
app bundlers put that module in its own initial chunk. Its import/export name lists (~1.3 kB
before gzip in core + scatter, included above) are most of render's +2.2 kB. A self-contained fill chunk
(its own copies of the shared helpers) avoids the extra chunk but measured +2.3 kB lazy and
+0.07 kB initial for core + scatter, so it was not taken. The IIFE grows by 0.6 kB (the loader,
and the inlined chunk wrapped as a lazily initialized module).

**Schema leaks.** A package's `dist/index.js` is one file, so an app bundler cannot drop an unused
module's top-level `attr.*()` calls or object spreads: they look side-effectful. The scatter
partial carried the bar, pie and table schemas (plus `coordinate()` calls, a `layoutSchema` spread
and `tableFont`), ~1.4 kB. They are now wrapped in `/* @__PURE__ */` IIFEs (bar, pie and table
`attributes.ts`, bar's `layoutSchema`); a `/* @__PURE__ */` on the outer call alone is not enough,
since bundlers keep the arguments' side effects. Also annotated: `plotlyjsGroup()` calls in core's
`colors/builtins.ts`, and top-level `new Matrix4()` / `new Vector4()` scratch objects in render's
`pick-window.ts` and traces-basic's `table/clip.ts` (a few dozen bytes each). The wrappers cost
~10 bytes in bundles that use the schemas.

**Audit (rolldown, per module).** After these changes, the core + scatter and basic partials carry
no other unused package code. Left, with sizes:

- `Chart#toJSON` still bundles the serializer (core `serialize/` + runtime `json.ts`, ~2.3 kB):
  an API decision (plan E21.6). Removed in wave R3 in favour of `chartToJSON(chart)`.
- Scatter's trace-level fill code (`scatter/fill.ts`, `fill-trace.ts`, `shared/stack/area.ts`:
  7.3 kB gzipped per module before minification, a few kB min + gzip) stays in the initial chunk:
  calc, autorange and `hoveron: 'fills'` use it synchronously. Splitting it needs the trace
  pipeline to await it (scatter interaction and stack belong to another workstream this wave).
- d3-time keeps a few top-level `interval.range` property reads and an unused `timeInterval()`
  call (dependency code, ~0.2 kB; bundlers keep property reads).

## Partial bundles

The full bundle registers every trace and component. To ship only what you use, import the
runtime and register trace modules yourself (`register()` lives in `@mk7s/holochart-runtime`;
core stays renderer-free, ADR-019):

```ts
import { createChart, register } from '@mk7s/holochart-runtime';
import { scatter, bar } from '@mk7s/holochart-traces-basic';

register(scatter, bar);
// createChart(…) now renders scatter and bar traces; other trace types are not included.
```

`three` must be installed next to Holochart (peer dependency). The exact `createChart` signature
is defined by the runtime (ADR-019, in progress); see the docs site's getting-started page.

## Follow-ups

- Prebuilt CDN variant bundles `holochart-basic`, `holochart-cartesian`, `holochart-3d` (plan
  E21.1): add IIFE entries to `packages/holochart/tsdown.config.ts` once the trace packages exist,
  and a size entry with a budget for each.
- Narrow `partial-basic` to named exports once the runtime API settles.

## Sizes after the V2-B3 renderer boundary (2026-10-12)

The structural renderer and picking contracts erase at build time. The native escape-hatch
check, cached public handle and export drawing-buffer validation add 0.16 kB to full ESM:
544.53 → 544.69 kB locally against its unchanged 545 kB budget and 560 kB hard ceiling.
Scatter is 159.93/160 kB and the 2D IIFE is 695.39/696 kB. All local size gates pass without
budget changes. These are level-9 gzip measurements; hosted CI calibration remains open in V2-A3.

## Sizes after V2-B4 geometric-mean category ordering (2026-10-12)

The schema values, multi-word order parser and compensated log-space aggregation add about
0.11 kB to core + scatter locally: 159.93 → 160.04 kB. Sharing the finite-count/min/max pass
trims 30 bytes from the initial implementation. Its synchronous core sorting API is needed on
native first draw; the scatter budget becomes 160.25 kB with a named ledger entry. Geo remains
209.99/210 kB, full ESM 544.79/545 kB and the 2D IIFE 695.50/696 kB. Their budgets and the
560 kB ceiling are unchanged. Hosted CI calibration remains open in V2-A3.

## Sizes after the V2-B4 scale registry (2026-10-12)

Numeric registration, symlog/signed-sqrt/logit defaults, tick and hover formatting, and mapped
range breaks add 1.05 kB to core + scatter (160.04 → 161.09 kB) and 1.44 kB to full ESM
(544.79 → 546.23 kB), locally. The registry resolves synchronous factory calls before native
calc, and calc prepares the linear coordinates consumed by the existing affine GPU transforms.
No large dependency was added. Initial limits are scatter 161.5, basic 255, full 547, geo 212,
graph 240, graph3d 228 and 2D IIFE 698 kB, each with a named ledger entry. The 560 kB ceiling
is unchanged.

Packaged workers/clients retain the shared scale factory for raw-grid preparation and fallback
parity: 3D worker 19.24 → 20.13/20.5 kB, 3D script 22.02 → 22.87/23.5 kB, stats worker
26.75 → 27.62/28 kB and stats script 30.37 → 31.27/32 kB. Separating a native-only factory is
an open C9 optimization. These are level-9 gzip measurements; V2-A3 hosted calibration is open.

## Sizes after the V2-B5 subplot registry (2026-10-12)

Pure placement metadata, captured family lookup and named-container numbering replace the old
unsupported-family table. Full ESM grows 0.38 kB locally (546.23 → 546.61/547 kB); scatter is
161.38/161.5 kB and the 2D IIFE 697.25/698 kB. All local gates pass without budget changes.
Rendering packages remain separate from geometry registration, including the opt-in geo package.
These are level-9 gzip measurements; V2-A3 hosted calibration remains open.

## Sizes after the V2-B6 coordinate frames (2026-10-12)

Named hover mapping, frame-based trace routing and retained screen selection geometry add
0.32 kB to core + scatter locally (161.38 → 161.70 kB), and the polar adapters bring full ESM
to 547.33 kB (from 546.61). The geo adapters bring the opt-in geo entry to 212.15 kB (from
211.34). Sharing the lasso pass and reusing projected scatter indexes remove duplicate work;
ordinary cartesian selections allocate no extra screen region. Synchronous first-pointer and
public hover dispatch keep the frame hooks in the initial chunk. No dependency was added.

The named budget ledger sets scatter 162, basic 255.5, full 548, geo 212.5 and graph 240.5 kB.
Basic is 255.02 kB (from 254.62), graph 240.27 (from 239.93), graph3d 227.64/228 and the
2D IIFE 697.97/698. The 560 kB full ESM ceiling is unchanged. These are local level-9 gzip
measurements; V2-A3 hosted calibration and C9 bundle strategy remain open.

## Sizes after V2-B7 config diagnostics (2026-10-12)

The pipeline logger is a 0.403 kB optional ESM chunk, loaded only with `config.debug: true`.
The initial entry keeps phase hooks and cancellable lazy dispatch. Removing the unused
`textRenderer` selector offsets part of that cost: scatter is 161.90/162 kB and full ESM
547.51/548 locally, with no changes to those budgets or the 560 kB ceiling.

The self-contained 2D IIFE inlines the small logger and grows 697.97 → 698.45 kB; its limit
is 699 kB with a named ledger entry. The ESM diagnostic chunk has its own 0.6 kB gate. These
are local level-9 gzip measurements; V2-A3 hosted calibration and C9 script strategy remain open.

## C9 worker dependency boundaries (2026-10-12)

The new `@mk7s/holochart-core/worker` subpath reconstructs built-in scales, range breaks and
pure bin/grid helpers without schema or plugin registration. Shared scale/break engines preserve
the main factory's mappings. Page fallback tasks keep registered functions; unsupported 3D
axis types select that fallback before starting a worker. The pure helper entry is measured
with all static dependencies, at 6.379/6.6 kB locally.

Standalone 3D worker: 20.39 → 13.86/14.5 kB; its script client: 23.11 → 17.08/17.5.
Stats worker: 27.88 → 21.53/22 kB; its script client: 31.51 → 25.28/26. These tightened
limits have measured ledger entries. An architecture check rejects registration validation or
external imports in the actual worker artifacts. The main script shares its array helper with
the 3D add-on, retaining one core instance.

Shared factory/captured-definition adapters add small costs to initial entries: scatter
162.03/162.25, basic 255.76/256, geo 212.52/213, graph 240.59/241 and graph3d 228.27/228.5 kB.
Full ESM is 547.84/548 and the 2D IIFE 698.56/699; those budgets and the 560 kB ceiling are
unchanged. This worker diet does not satisfy C9's 15–20 kB default-bundle reduction or 3%
headroom requirement. Locale tables are already opt-in and Troika drawing is already lazy;
measured family-specific calc/view boundaries remain the next default-bundle candidates.
These are local level-9 gzip measurements; V2-A3 hosted calibration remains open.

## C9 contour drawing boundary (2026-10-12)

Contour and histogram2dcontour drawing and label placement load on the first contour view.
The initial full ESM entry drops 547.835 → 544.510 kB, recovering 3.325 kB. Its budget tightens
from 548 to 545 kB. The deferred renderer measures 5.638 kB with its own 5.9 kB gate;
schemas, native calc, formatting and shared styles remain synchronous. The measurement charges
all deferred code and retains the existing mixed-chunk checks. Loading the contour view adds
about 2.313 kB to the combined initial-plus-view gzip size because of the adapter and separate
compression. Single-file script builds use the synchronous renderer directly, omitting the
loading adapter; the IIFE stays below its existing budget at 698.542/699 kB.

A hidden primitive holds readiness through loading and real view creation. The settle loop
then collects newly created fill/text promises before resolving `chart.ready` or export.
Pending updates use the latest context; disposed views do not draw after the import resolves.
This recovers only part of C9's 15–20 kB default diet. The 3% budget headroom acceptance,
560 kB ceiling and V2-A3 hosted calibration remain unchanged.

## C9 parallel drawing boundaries (2026-10-12)

Parallel coordinates and parallel categories load drawing and gesture handling on first use.
Their shared private adapter holds readiness through real view creation, forwards pending
updates with the latest context and stops drawing after disposal. Calc, defaults, descriptions
and hover queries remain in the initial entry. After loading, views create synchronously.
The IIFE omits the loading adapter and uses the original synchronous factories.

Full initial ESM falls 544.510 → 539.386 kB (5.124 kB), bringing the default diet to 8.449 kB
since the contour split. The deferred parallel views measure 6.372 kB with a new 6.6 kB gate.
Separate compression and the adapter add 1.248 kB when both views load. Stable family chunk
names keep these costs distinct from contour drawing. Artifact checks follow the initial
stats entry's static imports and source maps to prevent eager imports from undoing the boundary;
unit CI builds packages before those artifact checks run.

The existing 545 kB budget leaves 5.614 kB (1.03%) working room; the 560 kB ceiling is unchanged.
The IIFE remains 698.542/699 kB. The required 15–20 kB diet and 3% budget headroom remain open.
Held-download readiness, cold/warm export parity, parallel source/IIFE export parity, brushing,
category/axis dragging and existing visual baselines pass. These are local level-9 gzip
measurements; V2-A3 hosted calibration remains open.

## C9 local acceptance: hierarchy and indicator views (2026-10-12)

Treemap and icicle share a deferred rectangle renderer; sunburst, Sankey and indicator drawing
load on first use too. Indicator's gauge/number layout stays with its view. Query hooks, calc,
schemas and defaults remain initial. Package-private adapters hold readiness through real view
creation and share the tested update/disposal/retry behavior. Single-file scripts use synchronous
factories, preserving the IIFE at 698.542/699 kB.

Hierarchy drawing recovers 7.598 kB (539.386 → 531.788); indicator recovers another 4.644 kB
(→ 527.144). Their deferred chunks measure 9.817/10.2 and 4.816/5 kB respectively. The total
initial diet is 20.691 kB from 547.835, leaving 17.856 kB (3.28%) under the unchanged 545 kB
budget. The new `full-headroom` row gates the same initial file at 528.65 kB, exactly 97% of
545 kB, so future changes retain at least 3% room. The hard ceiling stays 560 kB. All deferred
view families together add 5.952 kB to combined gzip size through adapters and separate
compression; charts using them pay that cost on demand.

The size command now checks published workspace manifests: each package needs a whole-package
measurement, and any package added after C9 needs a budget and ledger entry. The existing 16
published packages' report-only rows remain grandfathered. This enforces the rule as the planned
packages are created; it does not create those packages. Actual-artifact guards inspect the
stats, hierarchy and finance static closures and their lazy chunks.

Local unit/coverage, package/type/API/size gates, held-download readiness, source/IIFE export
parity, drill-down, dragging, animated flow and existing visual baselines pass. The cold
extruded-treemap test holds drawing until extrusion has started, checking capture of primitives
created later. The local C9 acceptance is complete. V2-A3 hosted calibration remains open; the
3% gate must also pass there before the first v2 minor ships.

## B2 layout-stage interaction preparation (2026-10-12)

The optional layout-stage dispatch and polar projected-index adapter add 0.201 kB to initial
full ESM (527.144 → 527.345). It remains below the 528.65 kB working-room gate and the
unchanged 545 kB budget (3.24% headroom). Core + scatter is 162.069/162.25 and basic is
255.794/256 kB; the IIFE is 698.77/699. No budget changes are needed. The adapter uses the
existing Basic worker/client chunks, so worker artifacts and their gates remain unchanged.
These are local level-9 gzip measurements; V2-A3 hosted calibration remains open.

The geo layout-stage adapter uses the same Basic worker/client chunks, with no new worker
artifact or dependency. Core + geo is 212.679/213 kB locally; full ESM remains 527.345 kB.
All existing size gates pass without a budget increase.

## B2 graph node-index preparation (2026-10-12)

Graph node filtering, padding and point-tree packing share the existing standalone graph worker
and its lazy client. The worker grows 29.81 → 34.611 kB locally and has a named 35 kB budget
and ledger cause. It stays one self-contained file for hosted URLs and strict CSP. The lazy
client/bundling chunk measures 7.585/9 kB; its public and copied clients share host ownership.
The graph entry's shared spatial/calc helper chunk is charged separately at 5.812/6 kB,
with its own ledger entry; it is not included in the 7.585 kB client/bundling figure.

Initial core + graph is 240.998/241 kB, graph3d is 228.305/228.5, and full ESM remains
527.345/545 kB with the 528.65 kB working-room gate. Initial budgets and the 560 kB ceiling
are unchanged. Only the packed tree and padding return from the worker: queries use the
retained frame coordinates and visible-point IDs, avoiding two more 64-bit coordinate arrays
and their transfer (16 MB per million nodes). These are local measurements; hosted calibration
remains V2-A3 work.

## C2 startup optimization and graph worker boundary (2026-10-12)

The numeric typed-matrix shortcut and grid-summary loop changes add about 0.05 kB to initial
full ESM (527.345 → 527.396). It still passes the unchanged 528.65 kB working-room gate and
545 kB budget; the IIFE is 698.81/699 kB. Core + scatter is 162.115/162.25 and basic is
255.838/256 kB.

Graph's worker-only frame loop and prepared-index adoption now load with its existing lazy
client. This recovers initial working room: core + graph is 240.925/241 kB after the core
optimization (241.042 kB before the lazy move). The graph client/bundling chunk is 7.748/9 kB;
worker/helper gates still pass. No package export, native timing or budget changes are needed.
These are local level-9 gzip measurements; hosted calibration remains open.

## C2 exact grid-summary statistics (2026-10-12)

Calc now records first-minimum indices alongside its existing maximum and finite count.
Optional experimental grid insight metadata avoids repeating finite checks, counters and
extrema comparisons for complete grids, while retaining exact row/column sums and native
fallback for gaps or incomplete statistics. Profiled summary self time falls 83.3 → 35.0 ms;
[the dated audit](../perf/c2-first-draw-2026-10-12.md) records the noisy total timings and the
still-unmet heatmap target.

Full initial ESM measures 527.462/545 kB and retains the unchanged 528.65 kB working-room gate.
The self-contained 2D script grows 698.810 → 699.005 kB. Duplicate scan returns and dummy deferred
statistics were removed; matrix fallback flattening also avoids the argument limit for oversized
ordinary rows. The remaining exact-summary implementation cost has a 0.25 kB ledger adjustment
from 699 to 699.25 kB, because the single-file script includes its accessibility summary code.
All other size gates pass without a change. These are local level-9 gzip measurements; hosted
calibration remains open.

## C8 shared GPU buffer ownership (2026-10-12)

The text adapter keeps Troika's attribute cleanup fix with the lazy text engine. Its four used
exports reduce that measured bucket from 46.63 to 46.073 kB. SPLOM retains shared column uploads
while making every column reachable during final cleanup; one registered geometry owns retained
buffers until redraw or teardown. Both changes pass real-browser buffer-lifetime checks.

Full initial ESM is 527.615/545 kB and retains the unchanged 528.65 kB working-room gate.
Core + scatter is 162.136/162.25, basic 255.859/256 and core + graph 240.944/241 kB. The single-file
script inlines the text and matrix lifetime code: 699.005 → 699.304 kB. Its ledger adjusts the
699.25 kB limit to 699.5 kB after keeping text cleanup lazy and coalescing matrix cleanup.
All other gates pass without a budget change. These are local level-9 gzip measurements;
hosted calibration remains open.

## C8 native renderer allocation ownership (2026-10-12)

The renderer records its own shared-texture disposal callback before upload and releases only
that allocation at teardown. It also destroys programs left in the retiring renderer's cache.
A shared disposal helper removes repeated error handling across root, shared renderer and native
ownership code. Ownership capture must precede the first synchronous render; it cannot wait for
a lazy module without missing allocations.

Full initial ESM grows 527.615 → 528.086 kB (0.471 kB) and retains its unchanged 545 kB budget,
528.65 kB working-room gate and 560 kB ceiling. Measured partial entries are core + scatter
162.584, basic 256.333, core + geo 213.158, core + graph 241.393 and graph3d 228.851 kB. Dated
ledger entries adjust their limits by 0.5 kB for this synchronous backend fix. The single-file
script grows 699.304 → 699.795 kB and has a 700 kB limit. Other gates remain unchanged. These
are local level-9 gzip measurements; hosted calibration remains open.

## C8 CPU glyph atlas (2026-10-12)

The adapted lazy text engine generates independent SDF channels into CPU bytes, so chart
renderers upload the atlas without a separate glyph WebGL context. Removing unused native
upload exports also removes their shaders from the text chunk and the IIFE. All size gates pass
without budget changes: lazy text falls 46.073 → 43.59 kB (49 kB limit), and the IIFE falls
699.795 → 697.373 kB (700 kB limit). Initial full ESM measures 528.096 kB, below both its
545 kB budget and C9's unchanged 528.65 kB working-room gate. The
[dated glyph audit](../perf/c8-cpu-glyphs-2026-10-12.json) records byte counts and browser checks.
CPU first-draw timing and other-browser results remain unverified.

## C8 unified context accounting (2026-10-12)

Synchronous allocation guards account for native chart renderers, distinct shared pools and
participating maps in one seven-context ledger. The old dedicated-only counter is removed,
and failed initialization releases the reservation. The typed allocation error passes through
chart mounting without the WebGL-unavailable fallback. Guards must run before allocation and
cannot load lazily. Consolidation trims 4–56 bytes across the four affected partial entries.

Measured level-9 gzip: core + scatter 162.872 kB, basic 256.610 kB, graph 241.708 kB and
graph3d 229.111 kB. Dated ledger entries raise these four partial caps by 0.25 kB each
(to 163, 256.75, 241.75 and 229.25 kB). Full initial ESM is 528.448 kB; its 545 kB budget,
528.65 kB working-room gate and 560 kB ceiling are unchanged. The IIFE remains below its
unchanged 700 kB budget. The [budget audit](../perf/c8-context-budget-2026-10-12.json) records
byte counts and six mixed-map/dashboard browser checks.

## C8 request-scoped calc scratch (2026-10-12)

The optional runtime worker entry adds a bounded typed-array pool and a pooled handler.
Histogram/contour and iso/streamtube temporary arrays use it in workers and sliced fallbacks.
The pool implementation is isolated in `createPooledCalcHandler`; the base transport remains
smaller for scatter and graph tasks. This split removes four of the first attempt's lazy/worker
cap overruns. Standalone CSP workers must include their own pool implementation; those files
cannot defer it to a second chunk fetch. Initial bundles remain within their unchanged gates.

Measured min+gzip: runtime worker entry 3.997 kB, pooled/shared handler chunk 4.071 kB, 3D
worker 14.517 kB, 3D script client 17.767 kB, stats worker 22.332 kB and stats script client
26.064 kB. Six dated ledger entries adjust only optional/lazy caps to 4.25, 4.25, 14.75, 18,
22.5 and 26.25 kB respectively. The [allocation audit](../perf/c8-calc-pools-2026-10-12.json)
records exact byte counts and prior rounded measurements. Pool caches have byte and array-count
limits; returned calcdata stays independently allocated. Synchronous native calc adoption and
mixed-dashboard baseline heap are still open.

## C8 native scratch and binning boundary (2026-10-12)

The calc context carries minimal hooks for a chart-owned native scratch pool; the pool and
result-ownership scanner load on first use. Initial full ESM first exceeded C9 working room,
so histogram binning moved behind an on-demand module and shared empty/aggregation metadata
was split out to preserve that boundary. Direct pure math helpers remain synchronous; module
calc can suspend and `chart.ready` awaits it. Native binning now has its own 1.551/2 kB lazy gate.

Full initial ESM is 528.113 kB, retaining the unchanged 545 kB budget, 528.65 kB working-room
gate and 560 kB ceiling. The IIFE is 699.049/700 kB. Context-construction and teardown hooks
add small initial costs to entries without histograms: scatter 163.036, basic 256.752,
geo 213.591, graph 241.847 and graph3d 229.276 kB. Five dated ledger entries raise those
partial caps by 0.25 kB each to 163.25, 257, 213.75, 242 and 229.5 kB. No full or existing
lazy cap changes. The [native pool audit](../perf/c8-native-calc-pools-2026-10-12.json) records
allocations and bytes; it does not establish faster first draw or baseline heap.

## C6 scatter3d clipping and drawing boundary (2026-10-12)

Scatter3d drawing, line-mesh assembly and fragment clipping load together on first use.
The view waits for its line/marker primitives before creation. Finance, hierarchy, stats
and 3D drawing share the readiness adapter through the optional runtime `/view` entry.
Separating mode and far-wall helpers keeps their callers from retaining defaults and spike
drawing in shared chunks. The architecture guard checks the shipped static import closure
and requires a separate scatter3d drawing chunk.

Measured min+gzip: full initial ESM 521.32 kB, scatter3d view 9.58 kB, graph3d partial
230.12 kB, main IIFE 699.47 kB and 3D add-on 115.53 kB. The new view gate is 10.25 kB.
The dated ledger raises graph3d's cap from 229.5 to 230.25 kB and the add-on's cap from
115 to 116 kB for the remaining clipping cost after trimming redundant loading and shared
dependencies. Full ESM's 528.65 kB working-room gate, 560 kB ceiling and main IIFE's
700 kB cap remain unchanged. These are size measurements, not frame-rate evidence.

## C6 native object picking (2026-10-12)

The generic GPU picker now accepts native points and all three line topologies. Proxies clone
the native object without children, share geometry, and own their pick material. Point sizing
uses the renderer's full height for attenuation and DPR for its pixel footprint; native line
width is scaled for the offscreen target. Generic occluders clear prior IDs when they win depth.
The private adapter is included in both the public picker and its optional lazy build.

Clone-based proxies remove duplicate Three constructors from the initial closure. The native
adapter shares mesh material/depth setup, and the common shader uses a `PICK_POINTS` define.
These trims reduce graph3d from 230.60 to 230.52 kB and the main IIFE from 700.34 to
699.89 kB. Geo is 213.63/213.75 kB; full initial ESM is 521.70/528.65 kB working room.
Only graph3d's cap changes, from 230.25 to 230.75 kB in the dated ledger. Main IIFE's 700 kB
cap, full ESM's working room/ceiling and the 3D add-on's cap stay unchanged.

## C6 adaptive scene resolution (2026-10-12)

Scene camera listeners acquire temporary root-owned resolution caps and release them after
150 ms idle. Camera snapshots update in place, unchanged layout syncs skip adaptation, and
lease reduction avoids temporary arrays. The scene controller remains in the 3D add-on;
generic lease support lives beside root pixel-ratio ownership and restoration.

Full initial ESM is 522.12/528.65 kB working room, main IIFE 699.99/700 kB and the 3D add-on
115.90/116 kB. Graph3d measures 230.97 kB; its dated cap changes from 230.75 to 231.25 kB
for the remaining 217-byte overage. Full ESM and main/add-on caps stay unchanged. Adaptive
resolution reduces raster pixel count during motion; these size gates do not establish FPS.

## C6 shader instance culling (2026-10-12)

Cone and bar3d unit-template geometry now carries RTC-local bounds for all visible instances.
Bar bounds include full sizes; cone bounds conservatively include anchor displacement and
radial width under nonuniform/reversed axis scales. Missing instances stay out of the bounds.
Bounds are independent of translucent instance order, and unchanged cone scales skip rescans.
The helper is private to the 3D package and classic add-on.

The add-on measures 116.29 kB. Its dated cap changes from 116 to 116.5 kB for the 289-byte
overage; full initial ESM, graph3d and main IIFE caps are unchanged. Browser draw counts show
whole-trace off-camera instances skip drawing and resume inside. This provides no per-instance
culling within a partially visible trace, triangle LOD or integrated-GPU FPS evidence.

## C5 first-use price streaming math (2026-10-12)

Candlestick and OHLC keep ordinary calc synchronous and load incremental append math on
first streaming use. Once loaded, append calc runs synchronously. The full ESM math chunk
measures approximately 1.00 kB minified plus gzip, gated at 1.1 kB; its standalone script
companion measures 3.64 kB, gated at 3.9 kB. Core conversion and slot helpers are included
in the companion; the existing `Holochart.linearExtremes` supplies runtime extremes support.

Classic-script deployments serve `holochart-finance-stream.js` beside
`holochart.iife.min.js` and allow that module under their script policy. This file is fetched
only when a price trace appends. Finance, stats and basic companion URLs share the font
loader's script URL captured at evaluation time, with the page URL as the inline-script
fallback. ESM app bundlers retain their native dynamic import and chunk handling.

Full initial ESM measures 522.78/528.65 kB at the working-room gate. The main script is
699,995/700,000 bytes; its cap is unchanged and has almost no room left. The 3D add-on stays
116.29/116.5 kB. Moving math out of initial loading does not establish the full-chart 2 ms
append target: spacing, extremes, cross-trace layout and rendering still have full work.

## C5 raw price ranges (2026-10-12)

Appended calcs now retain unpadded x/low/high ranges. The first append scans the previous
calc; subsequent appends scan their tail only. Autorange applies the latest slot padding,
including changes from cross-trace grouping. The optional math receives the main module's
range cache explicitly, so classic-script loading shares state without exposing another global.
Ordinary calc extrema stay uncached. Shared slot construction and the existing finite-value
filter in `linearExtremes` avoid duplicate code without changing missing-price behavior.

All size gates pass: full initial ESM is 522.811/528.65 kB at the working-room gate, optional
price math is 1.036/1.1 kB, its script companion is 3.739/3.9 kB, and main IIFE is
699,998/700,000 bytes. The 3D add-on stays 116.289/116.5 kB. Existing caps are unchanged.
The main script still has almost no growth room. Range accumulation does not establish the
2 ms full-chart append target; native-GPU probes still identify view/buffer rebuilding as the
dominant cost.

## Decision trees and trace DOM layers (ADR-030, 2026-10-19)

The `decisiontree` trace lives in the graph package but has its own entry,
`@mk7s/holochart/decisiontree`, and its own export list, `tracesDecisionTree`, so that neither the
full bundle nor `@mk7s/holochart/graph` carries it (`tests/bundle/esm-no-decisiontree.spec.ts`
reads the bundled code for each trace's `type`). Its row, `partial: core + decisiontree`, is the
runtime with `tracesDecisionTree` registered: 117.68 kB, budget 120 kB. It has no traces-basic,
hence 46 kB less than core + scatter.

The runtime gained the DOM layer for traces (`TracePlotContext.domLayer`) and the lookup of views
that paint into image exports: 0.33–0.35 kB in every runtime entry. Not lazy: the layer is handed
out synchronously and a view asks for it in `create`. The export's composite step is in the lazy
export chunk. Two budgets moved with it (ledger lines): core + scatter 163.25 → 163.75 kB
(163.60 kB measured) and core + graph3d 231.25 → 231.75 kB (231.40 kB measured).

Three rows were over budget before this change, and are left alone here: `partial: basic` (257.23 of 257 kB), `partial: core + geo` (213.86 of 213.75 kB) and
`partial: core + graph` (242.41 of 242 kB), measured with the runtime addition stubbed out.

## Track D budgets (2026-12-06)

Track D (V3-D1 morphs between 2D and 3D, V3-D2 three.js objects in data space, V3-D3 presentation
effects) raised five budgets. Each has a ledger line in `tests/bundle/size/policy.ts`. Sizes are
measured locally (level-9 gzip).

| Row                        | Before Track D | Now       | Budget             |
| -------------------------- | -------------- | --------- | ------------------ |
| animation (lazy chunk)     | 6.35 kB        | 7.37 kB   | 6.4 → 8 kB         |
| full, ESM                  | 528.56 kB      | 530.53 kB | 545 → 548 kB       |
| full ESM working room (C9) | 528.56 kB      | 530.53 kB | 528.65 → 531.56 kB |
| IIFE, 2D (includes three)  | 709.11 kB      | 712.20 kB | 700 → 712.5 kB     |
| 3D add-on IIFE             | 116.73 kB      | 120.43 kB | 116.5 → 121 kB     |

- **C9:** the working-room gate is still exactly 97% of the full budget. The 560 kB ceiling is
  unchanged.
- **3D add-on:** the presentation effects (render chunk and effects view) go here, not into the 2D
  script (`scripts/build/iife-split.ts`). That saves 2.96 kB in the 2D script.
- **2D script:** it was already 9.11 kB over before Track D, from Track S (GPU aggregation and level
  of detail, streaming, shared renderer contexts). That growth is not broken down per item; the
  `iife` ledger line covers it.

## V4-L sharing entry points (2026-12-08)

Keep the sharing codec and the runtime's public-input guard out of the default ESM request
graph. Import the share API from `@mk7s/holochart/share`. A chart with `config.untrusted: true`
loads the guard before processing the figure. Synchronous schema validation still runs in
the core entry. Explicit repair and heuristic data checks live at
`@mk7s/holochart-core/diagnostics`. The packaged browser check asserts the initial closure
excludes the share codec and guard.

All figures below are local level-9 gzip values. The 2D classic script fell to 709,729 bytes
against its unchanged 712,500-byte limit. The full ESM entry fell from 540,464 to 536,117 bytes
against the unchanged 548,000-byte cap and 531,560-byte working-room gate. The working-room
check still fails by 4,557 bytes. Six partial ESM entries and the optional globe chunk remain
over their gates. A separate build of the committed baseline with the same bundler already
exceeded the limits for all six partial entries. No existing gates were raised.

### Follow-up for the sharing roll-out

Ordinary charts now leave scatter streaming and fill geometry, spike lines, linked-scale solving,
and the optional layout shapes and images out of their initial ESM bundle. A 3D mesh with explicit
triangles does not load hull construction. Graph color-axis defaults no longer pull in the
scatter renderer. The graph layout client defers main-thread fallback and link bundling, the
decision tree defers its image-export painter, and a globe fetches particles and elevation prisms
only when requested. Existing chart readiness or export promises still cover these loads.
The sharing, text, PDF, graph and globe checks continue to measure their optional downloads.

| Entry                     | Prior V4-L build | Follow-up | Unchanged limit |
| ------------------------- | ---------------: | --------: | --------------: |
| Full ESM, C9 working room |          536,117 |   525,824 |         531,560 |
| Classic 2D                |          709,729 |   710,773 |         712,500 |
| Core + scatter            |          170,276 |   163,713 |         163,750 |
| Basic                     |          268,335 |   260,301 |         257,000 |
| Core + geo                |          221,097 |   214,597 |         213,750 |
| Globe (base lazy chunks)  |           13,358 |    11,790 |          11,900 |
| Core + graph              |          249,747 |   222,383 |         242,000 |
| Core + graph3d            |          239,375 |   213,285 |         231,750 |
| Core + decision tree      |          122,753 |   120,114 |         120,000 |

The new globe flow and elevated-prism chunks measured 1,714 and 687 bytes. The graph client,
main-thread layout fallback and link bundler measured 5,162, 1,517 and 4,734 bytes respectively.
The full ESM entry regained 5,736 bytes of room under C9. The whole `pnpm size` job still fails
on basic (+3,301 bytes), geo (+847) and decision tree (+114). All three also failed on the
committed baseline. Core + scatter has only 37 bytes of local clearance, so check it on hosted CI.

### All sharing bundle gates pass

Table drawing and pointer handling load on first use in ESM. Schema, calc and the accessible
description still load synchronously. The single-file classic script keeps synchronous table
drawing. The map reuses scatter's draw and interaction helpers directly without retaining the
Cartesian trace registration, stacking and streaming paths. Decision trees lay out measured
cards once, share card sizing between DOM and Canvas, and load export-only placement with the
image painter. None of the existing budget limits changed.

| Entry                     | Before (Node 26) | Final (Node 26) | Final (Node 22) |   Limit |
| ------------------------- | ---------------: | --------------: | --------------: | ------: |
| Full ESM, C9 working room |          525,824 |         521,397 |         520,581 | 531,560 |
| Classic 2D                |          710,773 |         710,878 |         711,793 | 712,500 |
| Core + scatter            |          163,713 |         163,731 |         163,396 | 163,750 |
| Basic                     |          260,301 |         256,165 |         255,815 | 257,000 |
| Core + geo                |          214,597 |         210,352 |         209,960 | 213,750 |
| Core + decision tree      |          120,114 |         119,964 |         119,739 | 120,000 |

`pnpm size` passed all 93 rows. Node 22 ran the same gzip checks on the same built files. The
new table trace drawing chunk is 5,287 bytes on Node 26 against its own 8,000-byte gate. Core +
scatter and decision tree retain only 19 and 36 bytes of clearance on Node 26. Hosted CI is
still useful for cross-environment calibration.

The Dec 8 rollout rehearsal rebuilt the packages on Node 22 and passed all 78 enforced limits
without budget changes. Full ESM measured 520,616 of 531,560 bytes and classic 2D measured
711,877 of 712,500 bytes. The classic entry still has only 623 bytes of headroom.

After the BW-23 contrast fix, the Node 22 rebuild still passed all 78 limits. Full ESM was
520,719 bytes and classic 2D was 712,008 bytes. No limit changed.
