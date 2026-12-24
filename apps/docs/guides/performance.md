---
title: Performance guide
description: How Holochart keeps large and fast-changing charts responsive, what you control, how to measure a chart, and the measurements recorded so far.
status: complete
reviewed: 2026-09-23
---

# Performance guide

This guide explains what Holochart does to stay fast, what it leaves to you, and how to measure
a chart. It names the public settings. The chart pages have a "Performance notes" section each
for what is specific to a trace type.

## Page load

Give a chart container its final dimensions in CSS so the chart does not move the content below
it when it starts. If you already have an exported image, include it in the initial HTML with
alt text. Keep the image visible until the live chart is ready, then swap them in the same space.

Load only the charts the visitor can see. Defer charts below the fold, defer classic scripts,
and cache versioned scripts and fonts. Compress JS on the server and use the browser's Network
panel to check which files are requested before the chart first draws. The best preload is the
one you can verify is reused by the chart.

Holochart's docs CI reports Lighthouse LCP, total blocking time and CLS on the line-chart page,
dashboard guide and playground. It also measures three scripted chart clicks with the Event
Timing API. Those are controlled lab measurements and not substitutes for how real users
experience your page. Physical-phone and integrated-GPU laptop baselines are not yet recorded.
[How to interpret INP](https://web.dev/articles/inp).

### Serve scripts and fonts

Pin the full package version in CDN URLs so browsers can reuse cached bytes. For a chart visible
on arrival, open the CDN connection early and preload the script and the face the chart uses.
`defer` on classic scripts lets parsing continue and preserves their order. In this example
`chart.js` creates the chart after the Holochart script runs.

```html
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin />
<link
  rel="preload"
  as="script"
  href="https://cdn.jsdelivr.net/npm/@mk7s/holochart@0.1.0-alpha.0/dist/holochart.iife.min.js"
  crossorigin
/>
<link
  rel="preload"
  as="font"
  type="font/otf"
  href="https://cdn.jsdelivr.net/npm/@mk7s/holochart@0.1.0-alpha.0/dist/fonts/texgyreheros-regular.otf"
  crossorigin
/>
<script
  defer
  src="https://cdn.jsdelivr.net/npm/@mk7s/holochart@0.1.0-alpha.0/dist/holochart.iife.min.js"
  crossorigin
></script>
<script defer src="./chart.js"></script>
```

Use the same URL and CORS mode for the preload and script. Font preloads use `crossorigin` even
when hosted on the same origin. Check the Network panel for a reused preload and leave other
faces on demand. [MDN preload guidance](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/preload#cors-enabled_fetches).

Both CDN URLs serve the script at its ordinary `.js` path and negotiate compression through
`Accept-Encoding`. On December 13, 2026, with `Accept-Encoding: br, gzip`, jsDelivr returned
Brotli and UNPKG returned gzip for the versioned classic script. Check `Content-Encoding` for
the URL and CDN you use.
[Tested jsDelivr URL](https://cdn.jsdelivr.net/npm/@mk7s/holochart@0.1.0-alpha.0/dist/holochart.iife.min.js)
and [tested UNPKG URL](https://unpkg.com/@mk7s/holochart@0.1.0-alpha.0/dist/holochart.iife.min.js). <!-- keep-version -->

For self-hosting, the `@mk7s/holochart` package supplies `.br` and `.gz` next to the original
scripts in `dist/`. Configure the server to answer the ordinary `.js` URL with a supported
representation and the matching `Content-Encoding`, JavaScript `Content-Type` and
`Vary: Accept-Encoding` headers. Serve the original script to clients that request identity
encoding. Give content-hashed or versioned URLs long-lived immutable caching. Allow HTML and
unversioned entries to revalidate so clients can discover updates.

## What is fast by design

- **Frames render on demand.** A chart draws a frame when something changed and is idle
  otherwise. During a transition, a drag or a 3D camera motion it draws one frame per animation
  frame.
- **Point count does not add draw calls.** The markers of a `scatter` trace are one instanced
  draw call, and its line is one more, whatever the number of points. Bars are instanced
  rectangles, a heatmap is one textured quad, a candlestick trace is two draw calls. Draw calls
  grow with the number of traces and their parts, not with the data.
- **Zoom and pan move a transform.** Trace positions are uploaded in axis coordinates, not in
  pixels. A zoom or pan gives each trace a new transform and redraws the ticks. Buffers are not
  uploaded again. [Decimated lines](#long-lines) and splines are the exception.
- **Updates redo only what changed.** Each attribute declares what a change to it invalidates,
  so a color change does not recalculate data. See
  [What an update costs](/fundamentals/updating-charts#what-an-update-costs).
- **Hover does not scan the data on every move.** A scatter trace builds a spatial index on the
  first hover after its data changed. The index is in axis coordinates, so zoom and pan never
  rebuild it. 3D scenes pick on the GPU, in a small window around the pointer.

Because a trace costs draw calls and a point does not, prefer few large traces over many small
ones. A line breaks at `null` and `NaN` values, so segments with the same style can share one
trace.

## Pass typed arrays

Data arrays can be plain arrays or typed arrays (`Float64Array`, `Float32Array`, `Int32Array`
and the others, except the BigInt ones). For large data, typed arrays are the faster input:

- Validation and defaults keep every data array by reference. They do not copy or walk it.
- For a `scatter` trace on a linear or date axis without range breaks or period alignment,
  a `Float64Array` can be used directly as the calculated coordinates. Other numeric typed
  arrays are widened in one native call. Plain arrays are read element by element, which allows
  numeric strings and date strings to be parsed.
- A typed array always gets a `linear` axis when the axis type is detected. For timestamps,
  pass milliseconds since the epoch and set the axis type yourself.

```ts
const n = 1_000_000;
const x = new Float64Array(n); // milliseconds since the epoch
const y = new Float64Array(n);

createChart(el, {
  data: [{ type: 'scatter', mode: 'lines', x, y }],
  layout: { xaxis: { type: 'date' } },
});
```

Typed arrays are not uploaded to the GPU as they are. The renderer encodes scatter coordinates
into 32-bit buffers, which it keeps on the CPU side too so it can redraw after context loss.
Transformed axes can also need a separate calculated coordinate buffer. The same distinction
applies to [Arrow tables and DuckDB-Wasm results](/fundamentals/data-formats#apache-arrow-and-parquet).

[Data formats](/fundamentals/data-formats) covers the accepted formats.

## Keep updates small

[Updating charts](/fundamentals/updating-charts) describes every update call. For performance,
these are the points that matter:

- **Change one attribute by its path.** `chart.restyle({ 'marker.color': 'crimson' })` restyles.
  `chart.restyle({ marker: { color: 'crimson' } })` replaces the whole `marker` container, which
  plans a recalculation.
- **Leave data arrays alone unless the data changed.** `x`, `y`, `z` and `marker.size` are
  `calc` edits: the trace is recalculated and its geometry is uploaded again. Colors, widths
  and opacity are `style` edits.
- **Make several changes in one tick.** Update calls made in the same synchronous stretch of
  code share one pipeline run and one frame. Awaiting each call before the next gives one run
  and one frame per call.
- **With `react`, reuse data arrays.** `react` compares data arrays by reference. A new array
  with the same contents is a data change and recalculates the trace. Give traces a `uid` when
  their order changes, so that they keep their GPU objects.
- **Keep `config` constant.** A changed `config` re-creates the renderer and rebuilds
  everything.
- **Use `react`, not `newPlot`, to change a chart.** `newPlot` on an element that has a chart
  destroys it and builds a new one with a new renderer.
- **Hiding is not free for large traces.** `visible: false` and `'legendonly'` free the trace's
  GPU objects. Showing the trace recalculates it and builds them again.

Transitions run the update pipeline on every animation frame. See
[what animates](/fundamentals/transitions-animation#what-animates) for when to keep them short.

## Streaming

For live data, append with `extendTraces` instead of replacing arrays, and set `maxPoints` to
keep a rolling window. The call is described in
[Streaming appends](/fundamentals/updating-charts#streaming-appends).

For `scatter` traces an append takes a streaming path: only the new points are converted and
uploaded, and the autorange is updated from the points that came and went. Every other trace
type recalculates the edited trace on each append.

The main cases in which a scatter trace falls back to a full recalculation of that trace:

- the trace is stacked (`stackgroup`), uses `xperiod` or `yperiod`, or has multicategory
  coordinates;
- retained points move (a `prependTraces`, or a `maxPoints` that drops points) and a per-point
  array of the trace was not extended in the same call. That covers `text`, `customdata`,
  `ids`, array-valued `marker.color` or `marker.size`, and `x` or `y` left implicit;
- `maxPoints` trims the edited arrays by different amounts, which happens when they had
  different lengths;
- the same tick also extends and prepends the trace, changes its data with another call, or
  adds, deletes or moves traces.

**Append once per animation frame.** Every tick with update calls runs the pipeline and renders
a frame. If samples arrive faster than the display refreshes, let
[`streamTrace`](#stream-writer) collect them, or collect them yourself and make one call per
frame:

```ts
const pendingX: number[] = [];
const pendingY: number[] = [];
let scheduled = false;

// Call for every sample, at any rate.
function onSample(t: number, value: number) {
  pendingX.push(t);
  pendingY.push(value);
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    const update = { x: [pendingX.splice(0)], y: [pendingY.splice(0)] };
    chart.extendTraces(update, [0], 10_000).catch(console.error);
  });
}
```

**Start from typed arrays.** When the trace's `x` and `y` are typed arrays, appends write into
a buffer with spare room and allocate only when the room runs out. Plain arrays are replaced by
a new array on every append.

### Stream writer

<Since version="0.1.0-alpha.1" />

`streamTrace(chart, traceIndex, options)` returns a writer for one trace. It does the batching
above for you:

```ts
import { streamTrace } from '@mk7s/holochart';

declare const t: number, value: number, times: number[], values: number[];

const stream = streamTrace(chart, 0, {
  maxPoints: 20_000, // keep the last 20,000 points
  window: 10, // show the last 10 units of x (ms on a date axis)
  announce: true, // tell screen readers the newest value, at most every 15 s
});

stream.push({ x: t, y: value }); // one point
stream.write({ x: times, y: values }); // columns, or an array of points
stream.pipe(new WebSocket('wss://example.com/ticks')); // or an EventSource, or an async iterable
await stream.close(); // sends what is buffered and stops the sources
```

- Points are buffered and appended once per animation frame, numeric columns as typed arrays.
  While an append is still drawing, new points keep buffering and go out together when it is
  done, so a source that sends thousands of messages a second costs one append per frame.
- `maxPoints` keeps a rolling window, as `extendTraces`' `maxPoints` does.
- A numeric `window` slides the x range to the newest point. Set `windows: { x: 10, y: 'grow' }`
  to show the last 10 units of x and expand y to include every representable y value in each
  batch. Set `y` to a number for a sliding y range. The chart updates both ranges in the
  append frame. A growing range keeps its previous extent as points leave the ring buffer.
- `pipe` parses string messages as JSON. Each message can be one point, an array of points or
  columns. Pass `{ parse }` for another format.
- `announce` adds a polite live region to the chart. It says the newest point at most once per
  `interval` ms (15,000 by default), so a screen reader is told that the data moves without
  being flooded. The chart's own description is refreshed separately, throttled while streaming.
  Call `await stream.refreshSummary()` to flush buffered samples and refresh the accessible
  summary immediately.
- Every point needs the same keys. Points of other traces need their own writer.

<Example id="line/stream-writer" />

## Long lines

A dense line is decimated before it is drawn. This is
[`line.simplify`](/reference/scatter#line.simplify), which is on by default:

- Per pixel column, the line keeps the first, lowest, highest and last point, so at most four
  vertices per column. Each column keeps its vertical extent and the points where the line
  enters and leaves it.
- It applies to a run of points between gaps whose x values go in one direction and that has
  more than four points per pixel column. A line that goes back and forth in x is drawn whole.
- Only drawing is decimated. Hover, selection, autorange and markers use every point.
- The decimated path depends on the zoom, so it is rebuilt when the zoom changes the scale.
- Lines of 100,000 points or more read their columns from a multi-resolution pyramid that is
  built once per data set, and upload only the view plus a margin. A zoom or pan then reads the
  entries in view instead of the whole trace. The pyramid is not used for dashed lines,
  `line.shape: 'spline'` and stacked traces; those are decimated over the whole trace.
- Step shapes (`'hv'`, `'vh'`, `'hvh'`, `'vhv'`) are decimated only through the pyramid, so
  not below 100,000 points.

<Example id="timeseries/minute-bars" />

The interaction test suite checks this on a 300,000-point line with gaps. It draws the line
decimated and with `line.simplify: false`, and requires the same pixels within one pixel, from
fewer than a twentieth of the segments, at the full view, zoomed in, and after streaming points
in.

[Long and dense series](/fundamentals/dates-time-series#long-and-dense-series) has the details
for time series.

Dashed lines cost more than solid ones. Keep dashes for a few series. `line.shape: 'spline'` is
tessellated on the CPU, so it costs more than straight lines on large data.

## Many markers

By default every marker is drawn, and overlapping markers are filled again and again, so the
cost of a dense cloud grows with the marker size as well as the count.

- Keep markers small on large traces.
- [`marker.maxdisplayed`](/reference/scatter#marker.maxdisplayed) draws at most that many
  markers, taken at an even stride over the data. `0`, the default, draws all.
- [`marker.aggregate`](/reference/scatter#marker.aggregate) draws the trace as point density
  instead: see below.

### Millions of points: `marker.aggregate`

<Since version="0.1.0-alpha.1" />

`marker.aggregate` is a Holochart extension. With it, a scatter trace is drawn as the number of
points under each pixel, coloured on a log scale from one point to the densest pixel in view. A
cloud of millions of points stops being a solid blob, and the view can show dense and sparse
regions together as you pan and zoom.

```ts
declare const x: Float64Array, y: Float64Array; // millions of points

createChart(el, {
  data: [{ type: 'scatter', mode: 'markers', x, y, marker: { aggregate: 'auto' } }],
});
```

- `'auto'` draws density while there are more points in view than
  [`marker.aggregatethreshold`](/reference/scatter#marker.aggregatethreshold) per CSS pixel of
  plot area (default 1), and switches to markers as you zoom in. It switches back below half the
  threshold, so a view near the threshold does not flicker. `'density'` always aggregates.
  `false`, the default, always draws markers, as Plotly does.
- The binning runs on the GPU. Each point is a one-pixel draw into a float texture, and the
  colouring is a second pass. Pan and zoom rebin the view in the same frame; nothing is
  precomputed for a zoom level, and the drawing passes stay on the GPU. Up to 16,777,216 points,
  the positions are uploaded once. Larger density traces page positions into up to 64 MiB of GPU
  buffers per trace. Off-screen pages are skipped, so ordering the input by X or spatially
  grouping the rows can reduce uploads at closer zooms. A full view may still have to stream
  and bin every page. The source columns and packed positions must fit in browser memory. For
  100 million points, two `Float64Array` columns and the packed positions use about 2.4 GB.
- Above the paging threshold, `'auto'` remains in density mode when zoomed in. Switching to
  individual markers would upload the entire trace and lose the memory bound.
- Colours come from `marker.colorscale` when it is set, else from a ramp of the marker colour.
  Per-point colours, sizes and symbols are not used while the trace is drawn as density.
- Closest hover on a 2D density view reports the count in the pixel under the pointer. Hover
  events and templates can read `count`. In an unpaged view, the event also includes
  `pointNumbers` for bins with up to 32,768 samples, and click-to-select selects those samples.
  Box and lasso select individual points in unpaged views and include the selected sample count
  per device pixel in the `selected` event's `bins` array. Each bin carries a trace index, row,
  column, and count. The row starts at the bottom of the viewport. Selected points are not
  highlighted in density mode.
- Paged hover reads a single pixel asynchronously from the existing GPU count texture. Its
  `pointNumber` is the bin's `[row, column]` in device pixels, starting at the bottom left.
  When the count reaches the texture's precision limit the label shows “≥” and the event
  sets `countLimited` to `true`. With `clickmode: 'event+select'`, a click on an occupied
  paged pixel reports that bin in `selected.bins`, including when clicked before hover is ready.
- Box and lasso gestures on a paged view read the GPU count texture asynchronously after
  the gesture. `selected.bins` contains the counts of occupied pixels whose centers lie inside
  the selected shapes. An appended shape combines with the earlier shapes on the subplot.
  Each paged bin may include `countLimited: true`. Paged bins carry counts only, and
  `selected.points` contains any source rows selected on other traces.
- The density code is a separate chunk, loaded the first time a trace sets `marker.aggregate`.
- Counts are exact up to 16 million points per pixel where the browser can blend into float
  textures (desktop browsers). Elsewhere they are exact up to 2,048 per pixel on half-float
  textures, or 255 on 8-bit ones; denser pixels show as the densest colour.

<Example id="scatter/density" />

#### Hexagonal bins

`marker.aggregate: 'hexbin'` counts the points into hexagons instead of pixels, which reads
better when there are fewer points than pixels or when the bins should be visible.
[`marker.aggregatesize`](/reference/scatter#marker.aggregatesize) sets the hexagons' radius in
CSS px (default 10). The hexagons keep that size on screen, so zooming in bins finer in data
units, and panning re-bins every frame on the GPU like `'density'`: each point is drawn into its
hexagon's texel of a texture the size of the hexagon grid, and a second pass colours each pixel
from its hexagon, with a one-pixel gap between them. The same log colour scale, hover and
selection rules apply.

```ts
declare const x: Float64Array, y: Float64Array;

createChart(el, {
  data: [
    { type: 'scatter', mode: 'markers', x, y, marker: { aggregate: 'hexbin', aggregatesize: 12 } },
  ],
});
```

<Example id="scatter/hexbin" />

#### Kernel density

`marker.aggregate: 'kde'` draws a 2D kernel density estimate: the per-pixel counts blurred by a
Gaussian whose standard deviation is `marker.aggregatesize` CSS px (default 10), in two
separable GPU passes, and coloured on a linear scale from 2% of the peak (transparent below) to
the peak. Like the other modes it is re-estimated for every view, so the bandwidth stays the
same on screen and zooming in shows finer structure. Points outside the view do not contribute,
so the estimate fades slightly at the edges of the plot.

<Example id="scatter/kde" />

For a density of two variables that you want to read off as numbers, with a colour bar, bin
them with a [2D histogram](/charts/statistical/histogram2d) instead.

**Hover over millions of points.** Hover needs a spatial index of the trace. For a trace of a
million points or more, the index is built in a worker the first time the pointer hovers the
trace, whatever [`config.worker`](/reference/config#worker) says, and hover answers once it is
ready. Earlier versions built it on the main thread on the first hover, which blocked the page
for over a second at 10 million points. Where no worker can be created (a strict
Content-Security-Policy, for example), it is built on the main thread in slices of a few
milliseconds instead. With `config.worker` set to `true` or `'auto'`, the index is built in a
worker before the chart becomes interactive, for traces of any size.

The worker needs its own copy of the coordinates and marker sizes: 240 MB at 10 million
points, or 160 MB with one marker size for every point. It is held until the index is built.

In 3D, translucent markers are depth-sorted as the camera moves, for traces of up to 200,000
points. Larger translucent traces are not sorted. See
[3D scatter](/charts/3d/scatter3d#performance-notes).

## Pixels

Fill cost grows with the number of device pixels, which grows with the square of the pixel
ratio. Four config options set what the renderer is asked for. A change to any of them
re-creates the renderer, so set them when the chart is created.

| Option                                                 | Default     | Effect                                                                                               |
| ------------------------------------------------------ | ----------- | ---------------------------------------------------------------------------------------------------- |
| [`pixelRatio`](/reference/config#pixelRatio)           | `'auto'`    | `'auto'` follows `window.devicePixelRatio`, up to `maxPixelRatio`. A number from 0.25 to 8 fixes it. |
| [`maxPixelRatio`](/reference/config#maxPixelRatio)     | `2`         | The cap for `'auto'`. A 3× phone screen renders at 2× by default.                                    |
| [`antialias`](/reference/config#antialias)             | `true`      | Requests a multisampled WebGL context. `false` requests one without multisampling.                   |
| [`powerPreference`](/reference/config#powerPreference) | `'default'` | A hint to the browser: `'high-performance'` or `'low-power'`. Browsers may ignore it.                |

```ts
// One device pixel per CSS pixel: a quarter of the pixels of a 2× screen, and less sharp.
createChart(el, { ...figure, config: { pixelRatio: 1 } });
```

3D scenes default to `scene.motionPixelRatio: 1` <Since inline version="0.1.0-alpha.1" /> while their camera changes, restoring the
configured resolution after 150 ms idle. This reduces fill work during orbiting, camera flights
and auto-rotation. Set it to 0 to keep full resolution during motion, or another positive number
to choose the cap. The cap applies to the chart's render root, including other subplots sharing
that figure; separate figures on a shared renderer retain their own resolution. Resolution
changes requested during motion are restored when it ends. This reduces pixel count and does
not replace mesh LOD or establish a frame-rate guarantee.

Two more options change how much work a chart does:

- [`staticPlot: true`](/reference/config#staticPlot) draws the chart without interaction. No
  hover layer and no pointer or keyboard handling are attached.
- [`responsive: true`](/reference/config#responsive) watches the container with a
  `ResizeObserver`. A resize runs layout again and gives traces a new transform. It does not
  recalculate them.

## Many charts

Browsers limit the number of WebGL contexts per page. Holochart gives the first 4 charts on a
page a context each and draws every further chart through one shared renderer, which copies
each frame into that chart's canvas. [Dashboards](/guides/dashboards) explains the budget and
[`config.sharedRenderer`](/guides/dashboards#choosing-per-chart).

- Subplots of one figure share one canvas and one context, and are drawn in one frame.
- A chart on the shared renderer pays one copy per frame. For a chart that animates
  continuously at a large size, `sharedRenderer: false` avoids it.
- Call `purge(el)` or `chart.destroy()` when a chart leaves the page. It frees the chart's GPU
  resources, listeners and DOM nodes, and releases its WebGL context or its place on the shared
  renderer. A chart that is only removed from the DOM keeps all of them.

## Text

Text is drawn on the GPU from glyphs that are typeset asynchronously, in a web worker by
default. The promise of an update resolves after its text has arrived.

- Per-point text costs more than markers. Thousands of labels take noticeably longer to appear
  than the marks they belong to. Keep `mode: 'text'`, bar `text` and heatmap `texttemplate` for
  small data.
- Chart text uses WebGL SDF glyphs. The unused `textRenderer` config selector has been removed.
- The worker and the fonts are configured with `configureText`, for every chart on the
  page. See [Content Security Policy](/guides/csp).

Packed-package trials verify the default Basic, Stats, 3D and Graph worker entries with
Vite 8.3.0, webpack 5.111.1 and Next 16.4.0 (Webpack and Turbopack). Native output and source
buffers are preserved. In Next, mount charts in a browser Client Component and avoid creating
them during server rendering. These trials do not establish the large-data first-draw target
or change the default `config.worker: false`.

## What Holochart does not do

- **Worker support depends on the trace.** `config.worker` supplies the default for supported
  algorithms: graph layout, histogram/contour grids, isosurface/volume preparation, streamtube
  integration and scatter interaction indexes. Other calculations still run on the main thread.
  Layout, scene updates and GPU uploads remain on the main thread. Text typesetting also uses a worker.
- **No zero-copy upload** of typed arrays, as described [above](#pass-typed-arrays).
- **No downsampling other than line decimation.** Apart from `marker.maxdisplayed`, every
  marker, bar and other mark is drawn.
- **Debugging adds overhead.** `config.debug: true` logs update plans and pipeline phase timings
  to `console.debug`. They include asynchronous calc waits, but exclude later text/font settling
  and GPU rendering. Disable debugging when measuring normal performance.

## Measuring

Three things can be measured from the page: whether the chart is idle, how long an update
takes, and what a frame draws.

```ts
// Rendered frames. An idle chart renders none.
let frames = 0;
chart.on('afterrender', () => {
  frames += 1;
});

// Time until an update is drawn.
const start = performance.now();
await chart.restyle({ 'marker.color': 'crimson' });
console.log(`restyle: ${(performance.now() - start).toFixed(1)} ms, ${frames} frames`);

// What the last frame drew, and what the renderer holds.
const { render, memory } = chart.three.renderer.info;
console.log(render.calls, render.triangles, memory.geometries, memory.textures);
```

- The promise resolves when the frame has been submitted. The GPU may still be working on it.
- `chart.three.renderer.info` is three.js' `WebGLRenderer.info`. Holochart resets its `render`
  counters at the start of each frame, so they describe the most recent frame. On the
  [shared renderer](/guides/dashboards) they describe the last chart it drew, and `memory`
  counts every chart on it.
- `afterrender` and `beforerender` carry `time`, `delta`, `frame` and `continuous`. See
  [Events](/reference/events).
- Measure on the hardware your readers use. A browser's performance panel shows where the time
  of an update goes.

### The benchmark script

For contributor checks of complete price appends, run
`pnpm bench:prices --type=candlestick --axes=fixed --samples=20`.
It measures `extendTraces()` through chart readiness on a 100k-price chart, records the first
append separately from warm samples, and writes raw timings plus machine identity to
`performance-results/price-append.json`. Use `--type=ohlc` or `--axes=auto` for the other price
trace and autorange. The fixture is interactive, 640 × 400 at DPR 1, with the range slider
disabled. Debugging is off by default; `--phases` adds diagnostic pipeline timings, which
exclude later settling and GPU rendering. The total readiness measurement includes the
chart's frame flush, but does not use a GPU timer or `gl.finish()`. `--backend=software`
selects SwiftShader for a portable probe; the default requires a native GPU.

The Holochart repository has a benchmark for contributors, `pnpm bench:gpu` (`tools/bench`). It
opens examples in headless Chromium on the machine's real GPU, and refuses to run on a software
renderer. For each example it records:

- the first draw: from just before `createChart` to `chart.ready`, plus the GPU work still
  queued at that point;
- frame rate and frame times (median, 95th percentile, maximum) during a pan and a zoom sweep,
  or a camera orbit in 3D;
- the CPU time of the update and of the render call, the GPU time per frame, and the draw
  calls;
- the JavaScript heap.

Continuous integration renders with a software renderer, so it does not measure GPU speed. The
benchmark runs by hand.

A second benchmark, `pnpm bench:load`, times page load: from navigation to a drawn chart, for a
page that loads `holochart.iife.min.js` with a script tag and for an app built with Vite that
imports `@mk7s/holochart`. It splits each load into the HTML, the script download, parsing and
running the script, `createChart`, the wait for `chart.ready` and the first frame. It also counts
main-thread tasks over 50 ms, layout shift and the requests made before the chart is drawn. It
runs on a first visit and a repeat visit, optionally with a Fast 4G or Slow 4G connection and a
slowed CPU (`--profiles desktop,fast-4g,slow-4g`). It uses a software renderer, so the drawing
phases are slower than on a real GPU. Continuous integration runs it on every pull request and
compares it with the base branch on the same machine.

## Recorded measurements

Performance depends on the GPU, the browser, the size of the canvas and the pixel ratio. The
numbers below are the ones recorded in the repository, with the conditions they were measured
under. They are not guarantees for other hardware.

The project's targets are a 1,000,000-point scatter that pans at 50 fps or more on an M1-class
laptop, and a first render of 100,000 points in under 300 ms. Both are targets. What has been
measured against them is the marker renderer on its own, without a chart around it. No recorded
measurement times a complete 100,000-point scatter chart from `createChart` to `ready`.

### Marker renderer

Measured on 2026-09-23 on an Apple M1 Max (64 GB, macOS) in headless Chromium (Playwright) with
ANGLE on Metal, on a 1024 × 640 canvas at device pixel ratio 1. Frames were rendered back to
back, so these frame rates are throughput and are not capped by the display.
[Source](https://github.com/holochart/holochart/blob/main/docs/spikes/a-markers.md).

| Measurement                                               | Target   | Measured           |
| --------------------------------------------------------- | -------- | ------------------ |
| 100,000 markers: new renderer, marker set and first frame | < 300 ms | 24 ms (50 ms cold) |
| 1,000,000 markers of 3 px, pan (two point distributions)  | ≥ 50 fps | 119 and 160 fps    |
| 1,000,000 markers of 8 px, pan (the same distributions)   | ≥ 50 fps | 70 and 77 fps      |

### Charts

The results of the latest `pnpm bench:gpu` run are kept in the repository as a generated
report:
[docs/perf/gpu-benchmarks.md](https://github.com/holochart/holochart/blob/main/docs/perf/gpu-benchmarks.md).
It names the machine, the browser, the date and the commit of the run, and lists each scenario
with its target, the measured value and whether the target was met, for large line, heatmap,
candlestick, treemap, marker, 3D scatter, surface and volume charts. Read the numbers there
instead of a copy here: the report changes with every run, and not every target is met.

Two things to know when reading it. Headless Chromium paces frames at 60 Hz, so 60 fps is the
ceiling of the benchmark, and a frame-rate target counts as met at 95 % of its value. A first
draw is timed from just before `createChart` to `chart.ready`, plus the GPU work still queued at
that point.
