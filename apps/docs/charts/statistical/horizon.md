---
title: Horizon chart
description: Fit hundreds of time series on one screen as thin rows folded into colored bands.
status: complete
since: 0.1.0-alpha.1
chart: horizon
---

# Horizon chart

<ChartOverview />

## Overview

A horizon chart shows many series, one thin row each. Each row's values around an `origin` are
cut into `bands` of `bandsize`; the bands are folded onto each other, each a darker shade, so a
row a few pixels tall still shows how far a value is from the origin: light is a little, dark is a
lot. Values below the origin are drawn the same way in a second color. It is the chart for
monitoring a fleet of servers, sensors or stocks against a baseline, where small multiples of
line charts would each be too short to read.

Horizon charts are not part of the full bundle. Add one import next to it, or register
`tracesDistributions` from `@mk7s/holochart-traces-stats` in a partial bundle:

```ts
import '@mk7s/holochart';
import '@mk7s/holochart/distributions';
```

Pick a different chart when:

- there are a handful of series: a [line chart](/charts/basic/line) shows values directly;
- the values are not relative to a meaningful baseline;
- exact values matter more than spotting outliers: a [heatmap](/charts/scientific/heatmap) of
  the same matrix is easier to read off.

## Minimal example

```ts
import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';

createChart(document.getElementById('chart')!, {
  data: [
    {
      type: 'horizon',
      x: ['00:00', '00:05', '00:10' /* … */],
      y: ['srv-001', 'srv-002' /* … one label per row */],
      z: [
        [1.2, -0.4, 3.1 /* … */],
        [0.3, 2.2, 5.0 /* … */],
      ],
      bands: 3,
    },
  ],
});
```

<Example id="horizon/server-latency" />

## Data format

`z` holds the series, one row each (`z[row][column]`); `x` the position of each column, shared by
every row (default 0, 1, 2, …); `y` the label of each row (default its index). Missing values break
a row's curve.

## Variations

<ChartVariations />

### Basic

A `z` matrix with one row per series, folded into three bands around zero: blue above, red below, darker bands further from the origin.

<ExampleLink id="horizon/basic" />

### Negative values from the top

`mode: 'offset'` hangs negative bands from the top of the row instead of mirroring them up from the bottom.

<ExampleLink id="horizon/offset-mode" />

### A different origin

`origin` folds the rows around a value other than zero, here a comfortable 18 °C, so warm and cold read as two colors.

<ExampleLink id="horizon/origin" />

### Many series

Five hundred series in one trace. Each (sign, band) pair is one fill, so the chart takes a fixed handful of draw calls however many rows it has.

<ExampleLink id="horizon/many-series" />

## Styling

- `origin`: the value rows are folded around (default 0).
- `bands` (1–6, default 3) and `bandsize`: by default the largest distance from the origin in any
  row divided by `bands`, one scale for every row.
- `mode`: `'mirror'` (default) draws negative values up from the bottom of the row like positive
  ones; `'offset'` hangs them from the top.
- `positive.color` and `negative.color`: the top band's color; lower bands are lighter.
- `rowgap`: space above and below each row, as a fraction of the row spacing.

## Interactivity

Hover reports the cell under the pointer: its row, column and value as given (not folded), as
`%{z}`.

## Performance notes

The geometry is built per band and side across every row: a horizon chart of any number of rows
is at most 12 fills. Points are added where a curve crosses the origin or a band edge, so every
band is exact between columns. 120 rows of 288 columns draw in 6 draw calls.

## Accessibility notes

The trace describes itself with its series, points and bands and the highest value, and lists
every series' minimum and maximum, with where they happen, in its data table.

## Attribute reference

See the [horizon attribute reference](/reference/horizon).

## Related charts

- [Line](/charts/basic/line): a few series, values read directly
- [Heatmap](/charts/scientific/heatmap): the same matrix as colored cells
- [Ridgeline](/charts/statistical/ridgeline): distributions, not time series, in overlapping rows

## Plotly migration notes

Plotly.js has no horizon chart. The input is a heatmap's: `z` with one row per series, `x` for the
columns and `y` for the rows.
