---
title: Coming from Chart.js
description: How Chart.js datasets, options, chart types, scales, tooltips, plugins and updates map to Holochart figures.
status: complete
---

# Coming from Chart.js

Chart.js and Holochart are both declarative: you hand the library a configuration object and it
draws the chart. The shapes of the objects differ. Chart.js groups the chart around `labels` and
`datasets` and configures everything else in `options`; Holochart uses Plotly's figure, where
each series is a **trace** that carries its own `x` and `y`, and the chart around it is the
`layout`.

## When to switch, and when not to

Holochart draws on the GPU, so it keeps up where a Canvas 2D chart slows down: hundreds of
thousands of points, many charts on a page, live data. It also has the chart types Chart.js
leaves to plugins or does not have: heatmaps, box and violin plots, candlesticks, treemaps,
sankeys, maps, networks and 3D. Every chart gets hover, zoom, a text description and keyboard
access without plugins.

Chart.js is the lighter choice for a page with a few small charts: its bundle is much smaller,
it runs on any canvas, and its animations are more elaborate by default. Holochart needs WebGL2
and loads three.js.

## The same chart, side by side

::: code-group

```js [Chart.js]
import Chart from 'chart.js/auto';

new Chart(document.getElementById('chart'), {
  type: 'bar',
  data: {
    labels: ['Jan', 'Feb', 'Mar', 'Apr'],
    datasets: [
      { label: 'Visits', data: [12, 19, 3, 5] },
      { label: 'Signups', data: [2, 3, 1, 4] },
    ],
  },
  options: {
    plugins: { title: { display: true, text: 'Traffic' } },
    scales: { y: { beginAtZero: true } },
  },
});
```

```js [Holochart]
import { createChart } from '@mk7s/holochart';

const months = ['Jan', 'Feb', 'Mar', 'Apr'];

createChart(document.getElementById('chart'), {
  data: [
    { type: 'bar', name: 'Visits', x: months, y: [12, 19, 3, 5] },
    { type: 'bar', name: 'Signups', x: months, y: [2, 3, 1, 4] },
  ],
  layout: { title: { text: 'Traffic' } },
});
```

:::

Differences to notice:

- **The element is a container, not a canvas.** Holochart creates its own canvas inside a `div`
  and fills it, so give the `div` a size. The chart follows the container's size, as Chart.js
  does with `responsive: true`.
- **Each trace names its own `x`.** There is no shared `labels` array. Traces with different
  `x` values can share an axis, and categories, numbers and dates all work as `x`.
- **Bars start at zero.** A bar axis includes zero by default; `beginAtZero` has no equivalent
  because it is not needed. For other charts, set `yaxis: { rangemode: 'tozero' }`.

## Chart types

| Chart.js                          | Holochart                                                                                    |
| --------------------------------- | -------------------------------------------------------------------------------------------- |
| `line`                            | `{ type: 'scatter', mode: 'lines' }` ([Line](/charts/basic/line))                            |
| `line` with `fill: true`          | `{ type: 'scatter', mode: 'lines', fill: 'tozeroy' }` ([Area](/charts/basic/area))           |
| `line` with `stepped`             | `line: { shape: 'hv' }`                                                                      |
| `line` with `tension`             | `line: { shape: 'spline', smoothing: 1 }`                                                    |
| `bar`                             | `{ type: 'bar' }` ([Bar](/charts/basic/bar))                                                 |
| `bar` with `indexAxis: 'y'`       | `{ type: 'bar', orientation: 'h' }`, with `x` and `y` swapped                                |
| Stacked bars (`stacked: true`)    | `layout: { barmode: 'stack' }`; stacked areas use `stackgroup` on each trace                 |
| `scatter`                         | `{ type: 'scatter', mode: 'markers' }` ([Scatter](/charts/basic/scatter))                    |
| `bubble`                          | `{ type: 'scatter', mode: 'markers', marker: { size: r } }` ([Bubble](/charts/basic/bubble)) |
| `pie`                             | `{ type: 'pie', labels, values }` ([Pie](/charts/basic/pie))                                 |
| `doughnut`                        | `{ type: 'pie', labels, values, hole: 0.5 }`                                                 |
| `radar`                           | `{ type: 'scatterpolar', r, theta, fill: 'toself' }` ([Polar](/charts/scientific/polar))     |
| `polarArea`                       | `{ type: 'barpolar', r, theta }` ([Bar polar](/charts/scientific/barpolar))                  |
| Mixed charts (`type` per dataset) | Traces of different types in one `data` array                                                |

Pie and doughnut data are `labels` and `values` on the trace, the same names as in Chart.js but
without `datasets`.

## Options

| Chart.js `options`                  | Holochart                                                                                                   |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `plugins.title.text`                | `layout.title.text`                                                                                         |
| `plugins.legend.display: false`     | `layout.showlegend: false`                                                                                  |
| `plugins.legend.position`           | `layout.legend: { orientation, x, y, xanchor, yanchor }`                                                    |
| `plugins.tooltip.callbacks.label`   | `hovertemplate: '%{x}: %{y:,.0f} visits<extra></extra>'` on the trace                                       |
| `plugins.tooltip.mode: 'index'`     | `layout.hovermode: 'x unified'`                                                                             |
| `scales.x.type: 'time'`             | Nothing: dates in `x` make a date axis. Force it with `xaxis: { type: 'date' }`. No date adapter is needed. |
| `scales.y.type: 'logarithmic'`      | `yaxis: { type: 'log' }`                                                                                    |
| `scales.y.min`, `max`               | `yaxis: { range: [min, max] }`                                                                              |
| `scales.y.ticks.callback`           | `yaxis: { tickformat: '$,.0f' }` (a d3-format string), or `tickvals` and `ticktext`                         |
| `scales.y.title.text`               | `yaxis: { title: { text } }`                                                                                |
| `scales.y.grid.display: false`      | `yaxis: { showgrid: false }`                                                                                |
| A second y axis (`yAxisID: 'y1'`)   | `yaxis: 'y2'` on the trace, and `layout.yaxis2: { overlaying: 'y', side: 'right' }`                         |
| `backgroundColor`, `borderColor`    | `marker.color`, `marker.line.color`; `line.color` for lines                                                 |
| `pointRadius`                       | `marker.size` (a diameter in pixels, so twice the radius)                                                   |
| `responsive`, `maintainAspectRatio` | The chart fills its container; size the container                                                           |
| `animation`                         | `layout.transition` when you update with `react`; see [Transitions](/fundamentals/transitions-animation)    |
| Scriptable options (`(ctx) => …`)   | [Style functions or style rules](/fundamentals/conditional-styling) on per-point attributes                 |

The whole default look comes from a **template**. Switch it with `layout.template` (for example
`'plotly-classic'` for a white background) or for every chart with `setDefaultTemplate`. See
[Styling and themes](/fundamentals/styling-themes).

## Updating a chart

Chart.js mutates `chart.data` and calls `chart.update()`. Holochart takes the new state:

```js
// Replace the figure; Holochart diffs it and redraws only what changed.
await chart.react({ data: newData, layout });

// Or change single attributes.
await chart.restyle({ y: [[3, 7, 4, 9]] }, 0);
await chart.relayout({ 'yaxis.range': [0, 20] });

// Append live data, keeping the last 1,000 points.
await chart.extendTraces({ x: [[time]], y: [[value]] }, [0], 1000);
```

Destroy a chart with `chart.destroy()`, as in Chart.js.

## Plugins

Chart.js plugins hook into the drawing cycle. In Holochart most of what plugins add is part of
the figure:

- **Annotation plugin**: `layout.annotations` (text and arrows) and `layout.shapes` (lines,
  rectangles and bands in data coordinates). See [Shapes and images](/fundamentals/shapes-images).
- **Zoom plugin**: built in. Drag to zoom, `layout.dragmode: 'pan'` to pan,
  `config.scrollZoom: true` for the wheel, double-click to reset.
- **Data labels plugin**: `text` and `texttemplate` on the trace, with `textposition`.
- **Custom drawing**: the `beforerender` and `afterrender` events and the three.js scene; see
  [Core concepts](/getting-started/core-concepts#escape-hatches).

## Events

`options.onClick` and `onHover` become chart events with the points under the pointer:

```js
chart.on('click', (event) => {
  const point = event.points[0];
  console.log(point.x, point.y, point.curveNumber);
});
```

The [event reference](/reference/events) lists them all, including selection, legend clicks
and zoom changes.

## Next steps

- [Your first chart](/getting-started/first-chart) and [Core concepts](/getting-started/core-concepts)
- [Chart catalogue](/charts/)
- [Why Holochart](/getting-started/why-holochart): the case for and against
