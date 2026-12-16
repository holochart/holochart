# ADR-011: Calc can run in a Web Worker

- **Status:** Proposed. Reviewed 2026-10-11 and left Proposed by the owner: the prototype this
  ADR asks for before acceptance is not yet measured (backlogv2 V2-B2).
- **Date:** 2026-09-23
- **Related stories:** E1.9 (`config.worker`), E16.5, E16.7, E22.1; plan §3 principle 3, §4.2

## Context

Some calc steps are heavy: histogram binning over millions of values, KDE, contouring, marching cubes
(isosurface/volume), hierarchy layouts. On the main thread they block input and animation. Plan
principle 3 keeps validate, defaults, calc, and layout as pure functions that do not touch three.js,
so they can in principle move off the main thread (§4.2 marks them worker-able).

## Decision

Calc can run in a **Web Worker pool** when `config.worker: true`, or automatically when the input
data size exceeds a threshold. Data moves between threads as **transferred typed arrays**, not
structured-clone copies. Each trace module declares `calcWorkerSafe` in its contract (E22.1); traces
that are not worker-safe (for example, those using functional accessors,
[ADR-012](012-functional-accessors-non-serializable.md)) always run on the main thread. While calc is
pending, the figure renders progressively: axes and frame first, traces as their calc resolves
(E16.5).

## Implementation progress (2026-10-11)

The runtime accepts synchronous or promise-like calc, including streaming calc and the second
pass after category sorting. It waits before cross-trace stages, extremes and drawing. Every calc
receives an optional `CalcContext.signal`; a newer update aborts pending work, and late results
are discarded even if a module ignores the signal. Update promises and first-draw `ready` follow
the latest draw or its failure. Destruction aborts calc and resolves the waiting callers. Text
settling also follows newer pending calc. Export runs its own offscreen calc and waits for it.
`SyncTraceModule` keeps synchronous return types for modules used directly by other traces.
Dirty calcdata is unavailable during suspended work. A failed batch aborts its signal and
invalidates all partial results; the next update retries every stage, including when it only
changes style. Category-order second passes invalidate all affected traces before suspension.

The optional `@mk7s/holochart-runtime/worker` entry now provides shared transport, transferable
input/result ownership, cancellation and a cooperative iterator handler. Graph's transport uses
it, with its algorithm-specific protocol and sliced handler retained. The packaged graph worker
runs from an explicitly hosted URL under a same-origin CSP without blob workers or eval. The
shared entry is independent of core registry/colour initialization and is not imported by
synchronous charts. Its public types have their own API report and every module has 90% gates.

`histogram2d` now reads `CalcContext.worker`, which the runtime supplies from config. True
runs automatic bins, group resolution, aggregation and normalization through the host; `auto`
uses it at 100k samples. False remains the default and uses the optimized native calc. The
threshold is provisional. Original sample buffers stay attached; only private copies and calc
buffers transfer. Warnings and color extents return to the page, with abort checks before commit.
Worker and fallback use the same cooperative task. Native/cooperative binning pass the same
Plotly-reference tests, including date, log, category and shared-group behavior.

The stats package ships `dist/calc-worker.js` as one file without imports. Applications may
copy it to a same-origin CSP-approved URL and call `setStatsWorkerUrl(url)` before drawing.
Vite source workers and the hosted packaged worker are tested in Chromium. The classic IIFE
keeps its native calc and loads `holochart-stats-calc.js` on demand; that standalone ESM module
starts sibling `holochart-stats-worker.js` or runs sliced fallback. Deploy both optional files
beside `holochart.iife.min.js` when using worker calc. Changing the hosted worker URL cancels
its active requests. Pixel comparisons include first draw and PNG export for Vite and the
verbatim shipped IIFE. The IIFE test verifies no client download for synchronous calc.

A paired Node calc trial retains native throughput: 1M-sample medians are 231.61 ms at v1.0
and 233.93 ms after migration. Raw samples and scope are in
`docs/perf/histogram-worker-sync-2026-10-11.json`. This does not measure worker startup,
first draw or input latency.

Isosurface and volume now use the host for grid validation, extraction, mesh positions and
raymarch packing. Original inputs stay available for fallback; private copies preserve aliases
and offsets and yield before transfer. Chart/URL cancellation covers copying and active calc.
Paged mesh buffers avoid large growth copies; output copying also yields. Worker extents reach
the page before color mapping, including layout's colorbar lookup before calc. Shared coloraxis
reads are deferred, and style-only draws reuse known extents. False retains native sync calc.

`@mk7s/holochart-traces-3d` ships standalone `calc-worker.js`; `set3DWorkerUrl` selects a hosted
same-origin URL. The script add-on loads `holochart-3d-calc.js` and `holochart-3d-worker.js`
beside `holochart-3d.iife.min.js`. Deploy both optional siblings for worker calc. Their builds
reject imports. Real-thread and browser tests cover transfers, cancellation, fallback and
matching geometry/pixels for isosurfaces and both volume modes.

Streamtube calc also runs on that worker: rectilinear grid detection, numeric sorting, vector
and axis scaling, default/explicit starts, RK4 stepping, divergence/radii and output bounds.
Sorting and integration have bounded yields; paged output storage avoids growth copies in
fallback. Native synchronous calc and its exports remain available. The optional `auto` rule
uses 100k field nodes provisionally. Early norm/coloraxis lookup uses deferred cached extents;
cancelled work never commits them. Field inputs retain their buffers. The hosted standalone
worker and optional script client are shared with iso/volume. Tube-ring assembly remains in
the view because it needs the scene transform from layout.

Contour-field math runs on the stats worker: gap filling, presence masks, marching squares,
Bezier smoothing, clipping, filled regions, constraints and index-to-data coordinate conversion.
The cooperative Laplace solver keeps native arithmetic/order; stable count buckets avoid an
unbounded round sort. Paths accumulate in fixed pages, and large loops/copies yield. `contour`
sends raw values/coordinates and prepares the complete grid in its task; density contours also use
worker binning.
Cancelled fields do not commit color extents. Native/default calc remains synchronous; `auto`
provisionally selects worker fields at 100k cells. Native/cooperative reference suites, complete
real-thread fields and Vite/IIFE pixels match. Grid preparation defers native gap filling and
value statistics to the field task; returned raw/filled finite counts and maximum locations are
cached for descriptions. Colorbars use recorded extents rather than scanning raw values.

The optional runtime worker entry owns private input copying, shared by stats and 3D. Large
buffers copy in 64 KiB steps, containers yield, and aliases/offsets are preserved. Only completed
private copies transfer; originals remain available after worker loss. Chart signals and hosted
URL changes cancel pre-dispatch work too, including through the script bridge. Native contexts
that cannot be serialized still use sliced fallback with their original mappings. Built-in scale
identity survives the IIFE/client boundary; changed or hand-built mappings are never silently
reconstructed. Validation compares break maps without rebuilding categories on the page.

Pure native cell-grid math is shared by heatmap and contour through the stats package; Sci keeps
its original imports and public interfaces. Cooperative contour preparation handles ragged/typed
matrices, transpose, column placement, stable distinct sorting (including signed zero), categories,
date/linear periods, range breaks, edges and contour grid points. Large loops/copies yield,
including a wide single row. Grid and field return together before color extents are committed.
Auto routing uses a provisional 100k-sample or estimated-cell threshold, while small matrix auto
figures remain synchronous. Overall first-draw responsiveness remains open.

The optional pure `render/picking` entry prepares packed point trees without renderer/GPU
imports. Its finite filtering, Flatbush-compatible Hilbert mapping/partial sort and parent packing
have bounded yields; tree buffers and original-point ids transfer through the shared protocol.
PointIndex adopts matching snapshots without rebuilding and protects shared ids on invalidation.
Native byte/query parity, real worker ownership and cancellation are tested. Scatter uses this foundation through the awaited `prepareInteraction` hook, after final stacking
and category sorting but before extremes/layout/views. Its Basic worker also returns bounds,
sorted-axis flags and maximum marker radius. Default/small-auto stays synchronous and lazy;
style/transform runs reuse prepared caches, while calc/stack/stream changes rebuild them.
Originals survive private transfer and worker-loss fallback. The hosted Basic URL and optional
IIFE siblings share cancellation before import/copy completion. Other trace caches and generic
CPU-picking dispatch remain open; this does not prove first-draw latency acceptance.

The optional pure `render/geometry` entry assembles mesh normals, expanded vertices, indices,
bounds and centered intensity in worker calc or sliced fallback. The renderer adopts prepared
buffers only when source arrays and normal settings match; restyles preserve cached intensity.
Native arithmetic, flat/smooth pixel parity and real-thread transfer aliases are tested.

The representative 256³ first draw does not meet responsiveness: latest SwiftShader worst
timer delay is 484 ms (p95 0.6 ms), over 1.9M triangles. Moving mesh assembly off-thread reduced
its sampled main-thread build from 71.8 to 5.8 ms; SDF/WebGL startup and GPU uploads dominate
the remaining blocking. A CPU-SDF diagnostic failed at 1,381 ms and was not adopted.
`docs/perf/3d-worker-first-draw-2026-10-12.json` records the failed gate and command. Timer delay
is a proxy, not OS-pointer latency. This ADR stays Proposed. Hover indices,
progressive drawing, remaining bundler trials and end-to-end responsiveness still need work.

## Consequences

### C8 scratch storage (2026-10-12)

`createPooledCalcHandler` owns an exact type/length cache capped at 4 MiB and 128 arrays per
handler. Its optional third task argument supplies private scratch for one request. Completion,
error and cancellation close the request's scope; handler disposal aborts active work and clears
cached storage, and a reused host creates a fresh fallback. Returned buffers are excluded from
the cache even when a task returns a borrowed view. Detached, shared and partial storage is not
cached. Cache limits exclude the working set currently borrowed by active requests.

Histogram aggregation/CSR scratch, contour gap masks/frontiers, and iso/streamtube construction
pages use this in workers and sliced page fallbacks. Finished calcdata keeps independent storage.
The base `createCalcHandler` supports algorithms without pooling, so scatter and graph workers
do not include the pool implementation. The [allocation audit](../perf/c8-calc-pools-2026-10-12.json)
records fifty jobs per participating family with no further scratch allocations after warm-up,
preserved inputs/first outputs, and empty caches after disposal. It is not a timing or total-heap
measurement. Default synchronous native calcs still allocate independently; extending their
scratch reuse and proving mixed-dashboard baseline heap remain C8 work.

Native adoption (2026-10-12): `CalcContext.withScratch` loads a chart-owned pool on first use.
Histogram aggregation/CSR, contour gap masks, iso growth/spaceframe scratch and streamtube
growth/RK4 storage use it when worker calc is disabled. Completion, error and cancellation
release scopes; chart teardown retires late imports and prevents retired pools from publishing
late async results. The [native allocation audit](../perf/c8-native-calc-pools-2026-10-12.json)
records fifty jobs per path with stable scratch allocation counts, independent first outputs,
preserved input arrays and empty caches after disposal. Result and input-conversion arrays
remain independently allocated. Native histogram module calc loads binning math on demand;
the direct pure helpers remain synchronous. This proves reuse and ownership, not first-draw
timing or the fifty-cycle mixed-dashboard baseline heap.

### Positive

- The UI stays responsive for large datasets and expensive statistical traces.
- Enforces purity of calc: anything that cannot be serialized to a worker is caught early.
- Worker calc composes with future OffscreenCanvas rendering (E16.7).

### Negative

- Async calc complicates the update pipeline (stale results, cancellation, ordering).
- Transfers move ownership: the main thread loses access to transferred buffers unless we copy or
  transfer back, which interacts with the zero-copy ingestion path (E1.6).
- Worker startup and bundling (worker entry points, CDN/IIFE usage) add build complexity.
- Threshold heuristics need tuning and can surprise users.

### Follow-ups

- Benchmarks in `apps/bench` to choose the default threshold.
- Accept after an E16.5 prototype shows a net win on histogram/contour at realistic sizes.

## Alternatives considered

### Main thread only

Simplest; no async pipeline, no serialization boundary. Rejected as the only option because heavy calc
would freeze interaction on large datasets. It remains the default for small figures, and the pure
pipeline keeps it trivial.

## References

- `plan.md` §3 principle 3, §4.2 pipeline table, §6 ADR table, E16.5
- [ADR-012](012-functional-accessors-non-serializable.md)

## Pure reconstruction dependencies (2026-10-12)

C9 separates scale construction and analytic break math from registry lookup. Worker algorithms
import `@mk7s/holochart-core/worker` for the eight built-in mappings and pure data/bin helpers;
they do not retain schema/plugin registration. Main factories retain captured plugin definitions,
and cooperative 3D fallback tasks use the main registry. Unknown/custom scene mappings select
that fallback before cloning or worker startup. Stats contexts with modified/registered mappings
continue to retain their original context instead of reconstructing it from a type name.

Worker artifacts remain self-contained; their build includes the new subpath. The architecture
guard checks the shipped code, while native/worker conversion tests and packaged-worker tests
verify mapping and output parity. Core's new subpath has an explicit package export, API report
and complete dependency size entry. These contracts remain experimental until B8.

## Packed bundler trials (2026-10-12)

The pack-and-install suite builds production worker clients with Vite 8.3.0, webpack 5.111.1
and Next 16.4.0 using both Webpack and default Turbopack. React/React DOM are pinned at 19.3.0.
All sixteen Holochart packages come from tarballs installed into fixtures outside the workspace.
No source export condition or hosted-URL override is used: the bundlers must deploy the default
worker entries. Next imports the probe in a Client Component and starts charts after mounting.

Each trial checks eight native/worker PNG pairs (scatter, both 2D histograms, raw contour,
isosurface, both volume modes and streamtube), graph-force position bytes and preserved source
buffers. Instrumented workers must return `done` for all seven task kinds; constructor calls
alone do not pass. There are four distinct non-blob worker URLs and no fallback warning. The
complete ten-test consumer suite passes, including ordinary Vite/IIFE rendering, Node imports
and both TypeScript resolution modes. JSON reports are saved with the package test artifacts.
The four local reports are recorded in
[`bundler-worker-trials-2026-10-12.json`](../perf/bundler-worker-trials-2026-10-12.json).
Prior source/IIFE, hosted same-origin CSP and real-thread checks remain complementary evidence.

These trials close B2's bundler requirement. They do not establish the 1M/256³ first-draw target,
migrate the remaining interaction caches, decide the default or accept this ADR. It remains
Proposed until the measured-win requirements above are met.

The fixture setup follows webpack's [module-worker syntax](https://webpack.js.org/guides/web-workers/)
and Next's [explicit Webpack/Turbopack build options](https://nextjs.org/docs/app/api-reference/cli/next).

## Projected interaction preparation (2026-10-12)

`prepareInteractionStage: 'layout'` selects a second preparation boundary, after autorange,
automargins and cross-trace layout and before trace/component views. The default calc stage
keeps its original ordering. Both stages await promise-like work, hide affected calcdata until
the batch finishes, observe the run's cancellation signal and invalidate a failed batch for
retry. Debug timings include the new stage. The field remains experimental pending B8.

Scatterpolar and scattergeo prepare their final visible projected-point trees on the existing Basic worker at
this boundary. Projection and clipping stay on the page; only the spatial build/summaries use
the worker or sliced fallback. Native/default/small-auto remain lazy. A subplot-version change
during preparation causes a fresh build for the latest positions; style-only passes reuse the
prepared cache. Browser tests inspect `PointIndex.built` at actual public hover queries, before
the query can build a native tree, and verify first draw, relayout, retained inputs and matching
PNG exports for worker and startup-fallback paths.

Geo preparation waits for resolved location/projection layout. Rotation or rebasing replaces
the projected cache; a change during an await repeats preparation before the batch is exposed.
Affine pan/zoom preserves the base positions and their prepared tree. The browser checks cover
orthographic clipping, lazy-loaded Mollweide projections and coordinates resolved from a
GeoJSON URL, as well as worker-startup fallback.

This covers pipeline updates. Direct polar/geo drag previews mutate projections between passes
and still follow the existing native cache path. Their refresh, other trace caches and generic
CPU picking remain migration work; this does not close B2 or change the worker default.

Graph node trees now prepare at the original calc boundary once a pending layout resolves.
The graph's existing worker connection handles both layout messages and a private spatial task;
hidden-node filtering, maximum node padding and point-tree packing yield in sliced fallback.
Private copied buffers are transferred, leaving the chart's coordinates attached for retry.
Only the packed tree and padding summary return: queries use the original frame coordinates
with the tree's visible-point IDs, avoiding another pair of retained coordinate arrays.
Frame stamps prevent adopting a stale result; preparation repeats for a changed frame and
style/transform-only passes reuse the prepared cache. Chart and hosted-URL cancellation cover
lazy imports, copying and the task. Default/false/small-auto queries remain native and lazy.
The public and lazy copies of the client keep connection ownership in their shared module;
prewarming through the public entry and then preparing through a trace still uses one worker.
Graph protocol 3 rejects older hosted workers, which must be replaced with the new standalone
file to use the new task. The public layout request/response APIs retain their signatures.
Animated/dragged frames and graph link indices still use native cache builds.

## Graph layout default decision (2026-12-08)

Use `worker: 'auto'` for the 2D `graph` trace when neither the trace nor `config.worker`
specifies a preference. An explicit setting on the trace takes priority, followed by the
explicit chart setting. Keep the chart-wide default for other traces unchanged.

Use the existing thresholds. Force layouts can use the worker from 1,000 nodes or 5,000 links,
layered layouts from 3,000 nodes or 6,000 links, and force-directed bundling from 1,000 links.
Small graphs do not pay for worker startup. Preset and custom arrangements do not send a layout
to the worker. If the worker asset is unavailable or blocked by CSP, the same deterministic
algorithm runs cooperatively on the main thread. Set `worker: false` to opt out.

The packed webpack browser trial received a real `graph:force` completion with bit-identical
positions and attached input buffers, without a fallback warning. The packed default-path check
received one completion for 1,000 nodes, none for 32 nodes, and none with `config.worker: false`.
Parcel 2.16.4 and Rollup 4.70.0 also ran the explicit same-origin worker asset under strict CSP in
Chromium, Firefox and Playwright WebKit. Parcel 2 needed its
[package exports option](https://parceljs.org/features/dependency-resolution/#enabling-package-exports)
to resolve the worker-related package subpaths. Native Safari was not tested. This decision is
for graph layout only and does not accept the broader worker-pool proposal above.
