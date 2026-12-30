---
title: Smith
description: Impedances on a Smith chart, for matching antennas, amplifiers and transmission lines.
status: complete
chart: scattersmith
---

# Smith <Since version="0.1.0-alpha.3" />

<ChartOverview />

## Overview

A Smith chart shows impedances by how much of a signal they reflect. A perfect match is at the center,
and everything is reflected at the edge. Engineers use it to match antennas, amplifiers and cables,
because a series or parallel part moves an impedance along one of its circles.

The `scattersmith` trace has the markers, lines, text and fills of [scatter](/charts/basic/scatter),
with `real` and `imag` in place of `x` and `y`. It is drawn on a **Smith subplot**, `layout.smith`
(and `smith2`, `smith3`, … for more), which holds the two axes.

Pick a different chart when:

- the frequency matters more than the match: draw the return loss as a [line](/charts/basic/line);
- the values are an angle and a radius: use a [polar chart](/charts/scientific/polar);
- your readers have not met Smith charts before: they take practice to read.

## Minimal example

```ts
import { createChart } from '@mk7s/holochart';

createChart(document.getElementById('chart')!, {
  data: [{ type: 'scattersmith', real: [0.4, 1, 2], imag: [-0.6, 0, 1.5] }],
});
```

The first point, 0.4 − 0.6i, is 20 − 30i Ω on a 50 Ω line. The live example follows an antenna over
frequency:

<Example id="smith/basic" />

## Data format

- **`real` and `imag`.** Arrays (plain or typed) of the same length; the shortest one wins. A trace
  without one of them is hidden.
- **Normalized values.** Divide each impedance by that of the line, usually 50 Ω, so that `1` with
  `imag: 0` is a perfect match. Positive `imag` is inductive and in the upper half, negative is capacitive.
- **Reflection coefficients.** For a measured coefficient Γ, the impedance is (1 + Γ) / (1 − Γ).
- **Missing values.** A point with a value that is not a number breaks the line there unless
  `connectgaps: true`.

## Variations

<ChartVariations />

### Steps of a matching network

One trace per part shows which circle it moves along. Labels at the ends name the steps:

<ExampleLink id="smith/matching" />

### Zones of the standing wave ratio

A constant ratio is a circle around the center. `fill: 'toself'` fills the inner one and `'tonext'`
the ring between two:

<ExampleLink id="smith/mismatch-zones" />

### Several charts

Each trace names its chart in `subplot`. Colors from one color axis show the frequency on both:

<ExampleLink id="smith/subplots" />

### Choosing the grid

`realaxis.tickvals` and `imaginaryaxis.tickvals` say which values get a label and a grid line:

<ExampleLink id="smith/styled-axes" />

## Styling

- **Markers, lines, text and fills** take scatter's attributes. `line.shape` is `'linear'` or
  `'spline'`, and `fill` is `'toself'` or `'tonext'`. See the
  [scatter page](/charts/basic/scatter#styling), and
  [arrows along a path](/charts/scientific/polar#arrows-along-a-path).
- **Subplot.** `smith.bgcolor` and `domain`.
- **Axes.** `realaxis` and `imaginaryaxis` have `tickvals` and the usual tick, line and grid attributes
  (`ticks`, `tickformat`, `ticksuffix`, `showgrid`, `gridcolor`, `linecolor`, …). `realaxis.side` puts
  its labels above or below the line, and `layer: 'below traces'` draws an axis under the data.

## Interactivity

- **Hover.** The label shows the two parts of the impedance, then the point's `text`. `hoverinfo`
  takes the flags `real`, `imag`, `text` and `name`, and `hovertemplate` takes `%{real}` and `%{imag}`.
- **Selection.** `dragmode: 'select'` and `'lasso'` select the markers inside the box or lasso.
- **Events.** Points in `hover`, `click` and `selected` events carry `real` and `imag`.
- **Zoom and pan.** There are none on a Smith chart, as in Plotly.

```ts
chart.on('click', (e) => console.log(e.points.map((p) => [p.real, p.imag])));
```

## Performance notes

- Markers and text are drawn on the GPU, as in scatter. Their positions are computed on the CPU.
- In the script-tag build, `scattersmith` is in `holochart-smith.iife.min.js`, which the main script
  loads when a figure needs it.
- With `@mk7s/holochart-runtime` and your own module list, register `...smithTraces` from
  `@mk7s/holochart-traces-sci`. It holds `scattersmith` and `smithComponent`, which draws the axes.

## Accessibility notes

- **Screen readers:** the hidden description (see the [accessibility guide](/guides/accessibility))
  gives the number of points and the range of each part. The data table lists both parts of each point.
- **Keyboard:** Tab moves into the plot area, and the arrow keys then step through the points, each
  with its hover label.
- **Reading the chart:** say in the text which impedance the values are divided by, and where the best
  match is.

## Attribute reference

See the [scattersmith attribute reference](/reference/scattersmith) for every trace attribute, and
[`smith`](/reference/layout#smith) in the layout reference for the subplot.

## Related charts

- [Polar & radar](/charts/scientific/polar): the same trace features by angle and radius
- [Ternary](/charts/scientific/ternary): three parts of a whole
- [Scatter](/charts/basic/scatter): two variables on straight axes

## Plotly migration notes

- Attribute names, defaults and drawing match Plotly's `scattersmith` and `layout.smith`.
- `cliponaxis` is accepted, but markers at the edge are always drawn whole.
- `makeSubplots` takes `type: 'smith'` cells.
