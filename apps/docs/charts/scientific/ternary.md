---
title: Ternary
description: Markers, lines and filled areas for three components with a constant sum, such as soil texture, alloys and vote shares.
status: complete
chart: scatterternary
---

# Ternary <Since version="0.1.0-alpha.3" />

<ChartOverview />

## Overview

A ternary chart shows how a whole divides into three parts: clay, sand and silt in a soil, three
metals in an alloy, or the votes for three parties. Each corner of the triangle is 100% of one
component, the opposite side is 0% of it, and a point's place shows all three shares at once.

The `scatterternary` trace has the markers, lines, text and fills of [scatter](/charts/basic/scatter),
with `a`, `b` and `c` in place of `x` and `y`. It is drawn on a **ternary subplot**,
`layout.ternary` (and `ternary2`, `ternary3`, … for more), which holds the three axes.

Pick a different chart when:

- the parts don't add up to the same total, or the total matters: use stacked
  [bars](/charts/basic/bar);
- there are more than three parts: use stacked bars or
  [parallel coordinates](/charts/statistical/parallel-coordinates);
- your readers have not met ternary charts before: they take practice to read.

## Minimal example

```ts
import { createChart } from '@mk7s/holochart';

createChart(document.getElementById('chart')!, {
  data: [{ type: 'scatterternary', mode: 'markers', a: [6, 2, 1], b: [2, 5, 1], c: [2, 3, 8] }],
});
```

`a` is the top corner, `b` the bottom left and `c` the bottom right. The amounts are scaled so that
each point adds up to `ternary.sum`, which is 1 by default. The live example adds a smoothed line:

<Example id="ternary/basic" />

From rows of data, use the [Express](/express/mappings#ternary-charts) functions `scatterTernary`
and `lineTernary`.

## Data format

- **`a`, `b` and `c`.** Arrays (plain or typed) of the same length; the shortest one wins. They can
  be amounts, fractions or percentages, because each point is scaled to the subplot's `sum`.
- **Leaving one out.** With two arrays, the third component is what the other two leave of the
  trace's `sum`, or of `ternary.sum` when the trace has none. A trace with fewer than two arrays is
  hidden.
- **Percentages.** Set `ternary.sum: 100` to label the axes and hover values from 0 to 100.
- **Missing values.** A point with a value that is not a number, or whose components add up to
  nothing, breaks the line there unless `connectgaps: true`.

## Variations

<ChartVariations />

### Soil texture triangle

Each class is a closed outline with `fill: 'toself'`, named by a `mode: 'text'` trace. Classes take
hover on their area (`hoveron: 'fills'`) and samples on their points:

<ExampleLink id="ternary/soil-triangle" />

### Part of the triangle

`aaxis.min`, `baxis.min` and `caxis.min` cut the triangle to the corner where the data is. The
largest value of each axis is what the other two minimums leave of `sum`:

<ExampleLink id="ternary/subplots" />

### Nested regions

`fill: 'tonext'` fills up to the previous trace on the subplot, for a target and the tolerance around
it:

<ExampleLink id="ternary/fills" />

### One color per axis

An axis' `color` sets its title, labels and ticks. With `linecolor` and `gridcolor` to match, each
grid line can be followed back to its axis:

<ExampleLink id="ternary/styled-axes" />

## Styling

- **Markers, lines, text and fills** take scatter's attributes. `line.shape` is `'linear'` or
  `'spline'`, and `fill` is `'toself'` or `'tonext'`. See the
  [scatter page](/charts/basic/scatter#styling), and
  [arrows along a path](/charts/scientific/polar#arrows-along-a-path).
- **Subplot.** `ternary.bgcolor`, `sum` and `domain`.
- **Axes.** `aaxis`, `baxis` and `caxis` each have a `title`, `min`, and the usual tick, line and grid
  attributes (`dtick`, `tickformat`, `ticksuffix`, `showgrid`, `gridcolor`, `linecolor`, …).
  `layer: 'below traces'` draws an axis under the data.
- **Room for the titles.** The margins grow when the corner titles need it, unless
  `margin.autoexpand` is `false`. With a horizontal legend above the plot, the triangle gets smaller
  instead, so its top title doesn't cover the legend.

## Interactivity

- **Hover.** The label shows the point's `text`, then the three components. `hoverinfo` takes the
  flags `a`, `b`, `c`, `text` and `name`, and `hovertemplate` takes `%{a}`, `%{b}` and `%{c}`.
- **Zoom.** With `dragmode: 'zoom'`, drag between two points: the triangle that holds both becomes
  the view.
- **Pan.** With `dragmode: 'pan'`, drag to move a zoomed view, up to the edges of the full triangle.
- **Reset.** Double-click the triangle to set all three minimums back to 0, as Plotly does.
- **Selection.** `dragmode: 'select'` and `'lasso'` select the markers inside the box or lasso.
- **Events.** Drags emit `relayouting` while they move and one `relayout` at the end, with the keys
  `ternary.aaxis.min`, `ternary.baxis.min` and `ternary.caxis.min`. Points in `hover`, `click` and
  `selected` events carry `a`, `b` and `c`, scaled to the subplot's `sum`.

```ts
chart.on('click', (e) => console.log(e.points.map((p) => [p.a, p.b, p.c])));
```

## Performance notes

- Markers and text are drawn on the GPU, as in scatter. Their positions are computed on the CPU, and
  a pan step computes them again, so its cost grows with the number of points.
- In the script-tag build, `scatterternary` is part of `holochart-sci.iife.min.js`, which the main
  script loads when a figure needs it.
- With `@mk7s/holochart-runtime` and your own module list, register `scatterternary` with
  `ternaryComponent`, which draws the axes and runs the drags. `sciTraces` includes both.

## Accessibility notes

- **Screen readers:** the hidden description (see the [accessibility guide](/guides/accessibility))
  gives the number of points and the range of each component, by its axis title. The data table
  lists the three components of each point.
- **Keyboard:** Tab moves into the plot area, and the arrow keys then step through the points inside
  the triangle, each with its hover label.
- **Reading the chart:** title the three axes, and say in the text which way each one is read.

## Attribute reference

See the [scatterternary attribute reference](/reference/scatterternary) for every trace attribute,
and [`ternary`](/reference/layout#ternary) in the layout reference for the subplot.

## Related charts

- [Polar & radar](/charts/scientific/polar): the same trace features by angle and radius
- [Scatter](/charts/basic/scatter): two variables that are free of each other
- [Contour](/charts/scientific/contour): a value over two free variables

## Plotly migration notes

- Attribute names, defaults and drawing match Plotly's `scatterternary` and `layout.ternary`.
- `cliponaxis` is accepted, but markers at the edge are always drawn whole.
- Plotly leaves the room for the corner titles to its large default margins. Holochart's margins
  are smaller and grow for them.
- Not supported yet: ternary contours
  (`figure_factory.create_ternary_contour`).
