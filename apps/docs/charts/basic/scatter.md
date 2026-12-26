---
title: Scatter
description: Plot x/y points as markers to show the relationship between two variables.
status: complete
chart: scatter
launch-featured: true
---

# Scatter

<ChartOverview />

## Overview

A scatter plot draws one marker per data point at its x and y position. Use it to show the
relationship between two numeric variables, to spot clusters and outliers, or to plot many points
at once. Every scatter trace is drawn on the GPU, so there is no separate `scattergl` trace for
large data.

Scatter plots, [line charts](/charts/basic/line), and text labels all use the `scatter` trace
type. The `mode` attribute picks what is drawn: `'markers'`, `'lines'`, `'text'`, or a
combination such as `'lines+markers'`.

Pick a different chart when:

- the x values are ordered (time, sequence) and the trend matters more than single points: use a
  [line chart](/charts/basic/line);
- one axis is a list of categories and you compare amounts: use a [bar chart](/charts/basic/bar),
  or a dot plot (below) when the values don't start at zero.

## Minimal example

The figure sketch below shows the essential data shape. Open **Complete source** on the live
example for a runnable module with setup, dependencies and cleanup.

```ts
import { createChart } from '@mk7s/holochart';

const chart = createChart(document.getElementById('chart')!, {
  data: [{ type: 'scatter', mode: 'markers', x: [1, 2, 3, 4], y: [10, 15, 13, 17] }],
});
```

The chart fills its container, so give the element a size. Each trace takes the next color of the
colorway. The live example below has three traces with different symbols, sizes, and colors:

<Example id="scatter/clusters" />

## Data format

- `x` and `y`: the point coordinates. Plain arrays, typed arrays (`Float64Array`, `Float32Array`,
  ...), numbers, dates (`Date` objects or ISO strings such as `'2025-03-01'`), or category strings.
  The axis type (linear, date, category) is inferred from the values; set `xaxis.type` to override
  it.
- `x0`/`dx` and `y0`/`dy`: implicit coordinates when you leave out `x` or `y`. Point `i` is at
  `x0 + i * dx`.
- `text`, `customdata`, and `ids`: per-point extra data for labels, hover templates, and matching
  points across updates.
- A `null` or `NaN` in `x` or `y` leaves that point out (and breaks the line in `'lines'` mode).

See [Data formats](/fundamentals/data-formats) and
[Working with dates](/fundamentals/dates-time-series).

## Variations

<ChartVariations />

### Modes and symbols

When you don't set `mode`, Holochart uses Plotly's rule: `'lines+markers'` for fewer than 20
points, `'lines'` otherwise. Set `mode: 'markers'` for a pure scatter plot. `marker.symbol` takes
one symbol or one per point, and `zorder` raises a trace above the others.

<ExampleLink id="scatter/basic" />

### Colorscales and bubbles

Pass numbers to `marker.color` to map them through `marker.colorscale` (`cmin`, `cmax`, `cmid`,
`reversescale`). Pass numbers to `marker.size` for a bubble chart; `sizemode: 'area'` makes the
marker area, not its diameter, proportional to the value. Set `marker.showscale: true` to draw a
colorbar; `marker.colorbar` takes the full axis tick API (`dtick`, `ticksuffix`, `tickformat`, …)
plus `title`, `orientation`, `thickness` and `len`. Traces that set the same `marker.coloraxis`
share one scale and one colorbar.

<ExampleLink id="scatter/colorscale" />

### Text labels

Add `'text'` to `mode` to label points. `textposition` places each label around its marker (one
value or one per point), and `texttemplate` formats it with the same syntax as `hovertemplate`.

<ExampleLink id="scatter/text-labels" />

### Error bars

`error_y` and `error_x` draw uncertainty per point: from data arrays (symmetric or asymmetric),
as a percentage, a constant, or the square root of the value.

<ExampleLink id="scatter/error-bars" />

### Marker gradients

`marker.gradient.type` fills markers with a gradient. It starts with `gradient.color` at the center
(`'radial'`), the right (`'horizontal'`) or the bottom (`'vertical'`), and ends with
`marker.color`. Both attributes take one value or one per point, and the legend shows the gradient
too.

<ExampleLink id="scatter/gradients" />

### Points on the edge of the plot

Markers and labels are cut off at the edge of the plot. With `cliponaxis: false` they show whole,
which suits a range that ends exactly at the data, such as 0% to 100%. Points outside the axis
ranges stay hidden, also while you zoom. Lines, fills and error bars are always clipped.

<ExampleLink id="scatter/cliponaxis" />

### Grouped points

`layout.scattermode: 'group'` puts the points of several traces side by side at each position, as
`barmode: 'group'` does for bars. `scattergap` sets the room between positions, `orientation: 'h'`
groups along y, and a trace with the `offsetgroup` of a bar trace lines up with its bars. Hover
labels keep showing the position from the data.

<ExampleLink id="scatter/grouped" />

### Dot plot

A Cleveland dot plot is two or more marker traces over categories. Put the categories on the y
axis so long labels stay readable.

<ExampleLink id="recipes/dot-plot" />

### Dumbbell

A dumbbell chart joins each pair of dots. All connectors are one `mode: 'lines'` trace whose
points go `[start, end, null]` per category; the `null` breaks the line between categories.

<ExampleLink id="recipes/dumbbell" />

### Lollipop

A lollipop is a marker on a stem from zero. The stem is a capless, one-sided error bar:
`error_y: { symmetric: false, array: zeros, arrayminus: values, width: 0 }`.

<ExampleLink id="recipes/lollipop" />

## Styling

- `mode`: `'markers'`, `'lines'`, `'text'`, a combination such as `'lines+markers'`, or `'none'`.
- `marker.symbol`: the marker shape, such as `'circle'`, `'square'`, `'diamond'`,
  `'triangle-up'`, or `'x'`, with `-open`, `-dot`, and `-open-dot` variants. See
  [Marker symbols](/reference/marker-symbols).
- `marker.size`: size in pixels, or one per point (bubbles), with `sizemode`, `sizeref`, and
  `sizemin`.
- `marker.color`: one color, one per point, or numbers mapped through `marker.colorscale`.
- `marker.gradient` fills each marker with a gradient from `gradient.color` to `marker.color`:
  `type` is `'radial'`, `'horizontal'` or `'vertical'` (see [below](#marker-gradients)).
- `marker.opacity`, `marker.angle`, and `marker.line.color` / `marker.line.width` for the outline.
- `opacity` fades the whole trace; `zorder` changes the drawing order.
- `layout.colorway` sets the colors traces take in turn.

Most marker attributes accept per-point arrays. Values you don't set come from the
[template](/fundamentals/styling-themes).

## Interactivity

Hover, zoom, pan, and selection work on every scatter trace. Try them here: hover a point, drag to
zoom, double-click to reset, and use the modebar (top right, on hover) to switch to pan, box
select, or lasso.

<ExampleLink id="scatter/interactive" />

- **Hover.** `layout.hovermode` is `'closest'` by default. `'x'` and `'y'` show every trace at the
  hovered position, and `'x unified'` / `'y unified'` put them in one label. Change the label text
  with `hovertemplate`, for example `'%{x:.1f}, %{y:$,.2f}<extra></extra>'` (`<extra></extra>`
  hides the trace name box). `hoverinfo: 'skip'` turns hover off for a trace.
- **Zoom and pan.** `layout.dragmode` is `'zoom'` by default; set it to `'pan'`, `'select'`, or
  `'lasso'`. Double-click resets the axes. Wheel zoom is off for 2D plots unless you set
  `config: { scrollZoom: true }`.
- **Selection.** Box and lasso selection set `selectedpoints` and restyle points with
  `selected.marker.{color, opacity, size}` and `unselected.marker.*` (by default, unselected points
  fade to 20% opacity).
- **Events.** Listen with `chart.on('hover' | 'click' | 'selected' | 'relayout', ...)`. Each point
  in the payload has `curveNumber`, `pointNumber`, `x`, `y`, and `customdata`. See the
  [events reference](/reference/events).

```ts
chart.on('selected', (event) => {
  console.log(event.points.map((p) => p.pointNumber));
});
```

## 3D-native options

A Holochart extension (full bundle): on a filled trace (`fill`), `depth` turns the fill into a
slab with the line and markers on its front face — see [Area](/charts/basic/area#_3d-native-options)
and [Extrusion & 2.5D](/customization/extrusion-2-5d#areas-fills-with-depth). Traces without a
fill stay flat, but `layout.view3d` shows any scatter plot in perspective, with hover, zoom and
selection still exact.

## Performance notes

- Markers are instanced on the GPU. In the M0 marker benchmark on an Apple M1 Max, 100,000
  markers drew their first frame in about 25 ms, and 1,000,000 markers of 3 px panned at over
  100 fps ([spike A](https://github.com/holochart/holochart/blob/main/docs/spikes/a-markers.md)).
  Larger markers cost more fill time (about half that frame rate at 8 px).
- Pass typed arrays (`Float64Array`) for large data. On linear and date axes they are copied
  with one native call, where a plain array is read and checked value by value. See
  [Performance](/guides/performance#pass-typed-arrays).
- Style updates are cheap. `chart.restyle({ 'marker.color': 'crimson' })` only rewrites a color
  buffer; changing `x` or `y` recomputes the trace. See
  [Updating charts](/fundamentals/updating-charts).
- `marker.maxdisplayed` draws at most that many markers, evenly strided over the data.
- Text labels are typeset asynchronously, so thousands of labels take noticeably longer to appear
  than markers.
- `chart.extendTraces` / `prependTraces` stream points in: only the new points are converted and
  uploaded, and `maxPoints` keeps a rolling window. See [Line → Performance](/charts/basic/line#performance-notes).

## Accessibility notes

- **Screen readers:** a chart is a single `<canvas>`. The DOM mirror that describes traces and
  points to assistive technology is not built yet (planned for M2, see the
  [accessibility guide](/guides/accessibility)). Until then, add your own text alternative: an
  `aria-label` or visible caption on the container, and a data table for the key numbers.
- **Keyboard:** Tab moves into the plot area; ← / → then step through the points and ↑ / ↓ move to
  the trace above or below, each stop showing its hover label. See [the
  keys](/guides/accessibility#keys-in-the-plot-area).
- **Color:** don't rely on color alone. Vary `marker.symbol` between traces, and pick a colorscale
  that is readable in grayscale (such as `'Viridis'`) for numeric colors.

## Attribute reference

See the [scatter attribute reference](/reference/scatter) for every attribute, its type, and its
default, for example [`marker.size`](/reference/scatter#marker.size) and
[`error_y`](/reference/scatter#error_y). Hover and drag settings are in the
[layout reference](/reference/layout#hovermode).

## Related charts

- [Line](/charts/basic/line): the same trace with `mode: 'lines'`, for ordered data
- [Bar](/charts/basic/bar): compare amounts across categories
- [Horizontal bar](/charts/basic/horizontal-bar): ranked categories with long labels

## Plotly migration notes

- `scatter` and `scattergl` draw the same trace in Holochart. Existing `scattergl` figures need no rename.
- The default `mode` follows Plotly: `'lines+markers'` for fewer than 20 points, `'lines'`
  otherwise.
- Attribute names and the `hovertemplate` / `texttemplate` syntax match Plotly.
- `fill`, `stackgroup`, and `hoveron` are covered on the [area page](/charts/basic/area), and
  bubble sizing on the [bubble page](/charts/basic/bubble).
- Draw order matches Plotly: traces with a higher `zorder` draw on top; at equal `zorder`, bars
  draw below scatter traces whatever their order in `data`; then trace order.
