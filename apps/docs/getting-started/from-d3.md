---
title: Coming from d3
description: How to think about Holochart if you build charts with d3 — what the declarative figure replaces, what you lose, and where you still get d3-level control.
status: complete
---

# Coming from d3

d3 is a toolkit: scales, shapes, layouts and a data join, from which you build a chart one mark
at a time. Holochart is a chart library: you describe the chart as data and it draws the marks,
axes, legend, hover, zoom and keyboard access for you, on the GPU. The two overlap less than it
seems. Holochart uses d3's own modules for formats, times and map projections, so a lot of what
you know carries over.

This page is for deciding whether to switch, and for finding your way if you do.

## The same chart, side by side

A zoomable line chart of a time series. In d3 you write the chart:

::: code-group

```js [d3]
import * as d3 from 'd3';

const width = 800,
  height = 400;
const margin = { top: 20, right: 20, bottom: 30, left: 50 };

const x = d3.scaleUtc(
  d3.extent(data, (d) => d.date),
  [margin.left, width - margin.right],
);
const y = d3
  .scaleLinear(
    d3.extent(data, (d) => d.value),
    [height - margin.bottom, margin.top],
  )
  .nice();
const line = d3.line(
  (d) => x(d.date),
  (d) => y(d.value),
);

const svg = d3.select('#chart').append('svg').attr('viewBox', [0, 0, width, height]);
svg
  .append('clipPath')
  .attr('id', 'clip')
  .append('rect')
  .attr('x', margin.left)
  .attr('y', margin.top)
  .attr('width', width - margin.left - margin.right)
  .attr('height', height - margin.top - margin.bottom);

const path = svg
  .append('path')
  .attr('clip-path', 'url(#clip)')
  .attr('fill', 'none')
  .attr('stroke', 'steelblue')
  .attr('d', line(data));
const gx = svg
  .append('g')
  .attr('transform', `translate(0,${height - margin.bottom})`)
  .call(d3.axisBottom(x));
svg.append('g').attr('transform', `translate(${margin.left},0)`).call(d3.axisLeft(y));

svg.call(
  d3
    .zoom()
    .scaleExtent([1, 32])
    .extent([
      [margin.left, 0],
      [width - margin.right, height],
    ])
    .translateExtent([
      [margin.left, -Infinity],
      [width - margin.right, Infinity],
    ])
    .on('zoom', ({ transform }) => {
      const zx = transform.rescaleX(x);
      path.attr(
        'd',
        line.x((d) => zx(d.date)),
      );
      gx.call(d3.axisBottom(zx));
    }),
);
// Tooltips, a legend, keyboard access and a screen-reader description are still to write.
```

```js [Holochart]
import { createChart } from '@mk7s/holochart';

createChart(document.getElementById('chart'), {
  data: [
    { type: 'scatter', mode: 'lines', x: data.map((d) => d.date), y: data.map((d) => d.value) },
  ],
  layout: { dragmode: 'pan', xaxis: { type: 'date' } },
  config: { scrollZoom: true },
});
// Hover labels, axis formatting, double-click to reset, a legend, keyboard access and a
// screen-reader description come with the chart.
```

:::

The Holochart version is shorter because it is a different kind of tool, not because it is
cleverer. Everything the d3 version spells out (scales, axes, the clip path, the zoom behaviour)
is decided by the figure's `layout`, and you change it by changing the figure.

## How the ideas map

| In d3                                                 | In Holochart                                                                                                                                                 |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `selection.data(rows).join('circle')`                 | A trace: `{ type: 'scatter', mode: 'markers', x, y }`. One trace draws every point; there is no element per point.                                           |
| Enter, update, exit                                   | `chart.react(newFigure)` diffs the figure and updates only what changed. Match points across updates with `ids`.                                             |
| `d3.scaleLinear`, `scaleLog`, `scaleUtc`, `scaleBand` | Axis `type`: `'linear'`, `'log'`, `'date'`, `'category'`, plus `'symlog'` <Since inline version="0.1.0-alpha.1" />. The axis builds the scale from the data. |
| `d3.axisBottom(x).ticks(5).tickFormat(…)`             | `xaxis: { nticks: 5, tickformat: '.2s' }`: the format strings are d3-format and d3-time-format strings.                                                      |
| `d3.zoom()`                                           | Built in: drag to zoom or pan (`layout.dragmode`), wheel with `config.scrollZoom`, double-click to reset.                                                    |
| `d3.brush()`                                          | `dragmode: 'select'` or `'lasso'`, and the `selected` event with the chosen points.                                                                          |
| `attr('fill', (d) => color(d.value))`                 | `marker: { color: values, colorscale: 'Viridis' }`, or a [style function](/fundamentals/conditional-styling#style-functions).                                |
| `d3.transition()`                                     | `layout.transition` on `react`, or frames and `animate()`. See [Transitions](/fundamentals/transitions-animation).                                           |
| `d3.forceSimulation`, `d3.tree`, `d3.pack`            | The `graph` trace (force, tree and layered layouts; add `import '@mk7s/holochart/graph'`), `treemap`, `sunburst`, `icicle`, `sankey`.                        |
| `d3.geoPath(d3.geoNaturalEarth1())`                   | `layout.geo.projection.type: 'natural earth'`: the projections are d3-geo's (add `import '@mk7s/holochart/geo'`).                                            |
| Tooltip `div` and `mouseover` handlers                | Hover labels by default; `hovertemplate` with `%{y:.2f}` for the text; the `hover` event for your own.                                                       |

## What you gain

- **Size.** Every trace is drawn with instanced GPU primitives, so a scatter of a million points
  pans as smoothly as one of a thousand. An SVG chart with one element per point slows down in
  the tens of thousands; d3 on a canvas scales further but leaves hit-testing, hover and
  redraw scheduling to you. The
  [comparison benchmark](https://github.com/holochart/holochart/blob/main/docs/perf/comparison.md)
  measures Holochart against d3 with SVG and with Canvas 2D on the same charts.
- **Interaction you would otherwise write**: hover labels, zoom, pan, box and lasso selection,
  legends that toggle traces, a mode bar, range sliders, linked axes and image export.
- **3D, and 2D that turns into 3D.** d3 has no 3D. Holochart has 3D scenes, and any bar, pie,
  heatmap or area chart can be extruded and tilted. See [2.5D and extrusion](/customization/extrusion-2-5d).
- **Accessibility by default.** Each chart gets a text summary of what it shows, a data table and
  keyboard navigation for screen-reader users. With d3, you build all of that yourself. See
  [Accessibility](/guides/accessibility).
- **A figure you can store.** A Holochart chart is a JSON object: save it, send it, diff it,
  validate it, generate it from Python or let an AI agent write it.

## What you lose

Be clear-eyed about these before switching:

- **Marks Holochart does not have.** d3 can draw anything you can describe with SVG paths.
  Holochart draws the chart types in its [catalogue](/charts/). A bespoke one-off graphic, such as
  an editorial illustration with hand-placed annotations, is still a d3 job.
- **An element per mark.** There is no `<circle>` to style with CSS, attach a listener to, or
  inspect in the devtools. Style points through the figure, and handle events on the chart.
- **SVG in the page.** Holochart draws on a canvas with WebGL2. It [exports SVG and
  PDF](/guides/export#editable-svg), with 3D scenes, heatmaps and images embedded as pictures. On a
  server, the headless exporter (`@mk7s/holochart-export`) needs a Chromium browser, where d3 writes an SVG string
  with Node alone.
- **Browsers without WebGL2.** There is no fallback; d3's SVG works everywhere.
- **Total control of the animation.** `layout.transition` and frames cover the common cases. A
  custom choreography of enter, update and exit, staggered per element, is d3's strength.

## Where you still get d3-level control

- **Style functions.** Any per-point attribute accepts a function, called once per point, as in
  d3: `marker: { color: (p) => (p.y > 0 ? 'seagreen' : 'crimson') }`. When the figure must stay
  JSON, use [style rules](/fundamentals/conditional-styling#style-rules) instead.

  <Example id="bar/style-functions" />

- **d3's own formats.** `tickformat`, `hoverformat` and `%{…}` placeholders in `hovertemplate` and
  `texttemplate` take d3-format and d3-time-format strings, so `'.2s'`, `'$,.0f'` and `'%b %Y'`
  mean what they mean in d3. See [Hover and text templates](/fundamentals/hover-text-templates).
- **The three.js scene.** `chart.three.scene`, `chart.three.renderer`, `chart.getTraceObjects(i)`
  and the `beforerender` event let you add and change objects in the scene the chart draws. See
  [Core concepts](/getting-started/core-concepts#escape-hatches).
- **Your own trace types.** A trace type is a module that registers with the chart: a schema,
  a calc step and GPU objects. The contract is still marked experimental; see
  [Extending](/extending/trace-module-contract).
- **Events with data.** `click`, `hover`, `selected` and `relayout` carry the points and ranges,
  so your own d3 code can sit next to the chart and react to it.

## Three classic d3 charts in Holochart

A force-directed network, laid out by link forces as `d3.forceSimulation` would:

<Example id="graph/force" />

A choropleth on a d3-geo projection:

<Example id="choropleth/basic" />

A time series with a range slider, the "focus and context" chart:

<Example id="timeseries/range-slider" />

## Next steps

- [Your first chart](/getting-started/first-chart) and [Core concepts](/getting-started/core-concepts)
- [Conditional styling](/fundamentals/conditional-styling): style rules and style functions
- [Performance](/guides/performance): big data, typed arrays and streaming
- [Why Holochart](/getting-started/why-holochart): the case for and against, with numbers
