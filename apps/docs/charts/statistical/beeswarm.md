---
title: Beeswarm
description: Show every observation of each group as a marker, packed side by side so none overlap.
status: complete
since: 0.1.0-alpha.1
chart: beeswarm
---

# Beeswarm

<ChartOverview />

## Overview

A beeswarm draws one marker per sample at its value along x and pushes it off its row, along y,
just far enough that no two markers overlap. Unlike a [strip plot](/charts/statistical/strip),
whose random jitter lets close points cover each other, the swarm's outline is the shape of the
distribution and every point stays visible. It suits tens to a few thousand samples per row.

Beeswarms are not part of the full bundle. Add one import next to it, or register
`tracesDistributions` from `@mk7s/holochart-traces-stats` in a partial bundle:

```ts
import '@mk7s/holochart';
import '@mk7s/holochart/distributions';
```

Pick a different chart when:

- a row has tens of thousands of samples: the swarm fills its row and markers overlap at its
  edges; use a [ridgeline](/charts/statistical/ridgeline) or a [violin](/charts/statistical/violin);
- the exact value of each point matters less than the summary: use a
  [box plot](/charts/statistical/box).

## Minimal example

```ts
import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';

createChart(document.getElementById('chart')!, {
  data: [
    {
      type: 'beeswarm',
      x: [92_000, 128_000, 84_000 /* … */],
      y: ['Design', 'Engineering', 'Sales' /* … */],
      marker: { size: 5, colorscale: 'Viridis' },
    },
  ],
});
```

<Example id="beeswarm/salaries" />

## Data format

`x` holds the values and `y` the row of each one, usually a category; without `y` every sample is
in one row at y = 0. `text` gives each sample a hover text. Samples with a missing `x` or `y` are
skipped.

## Variations

<ChartVariations />

### Basic

An `x` value and a `y` row per point; markers that would overlap are pushed off the row's center line.

<ExampleLink id="beeswarm/basic" />

### One side

`side: 'positive'` stacks markers only above the row, like a dot plot.

<ExampleLink id="beeswarm/one-sided" />

### Named points

`text` names each point in its hover label.

<ExampleLink id="beeswarm/labels" />

### Many markers

Fifty thousand markers. Above 5,000 points per row, placement switches from exact interval packing to hexagonal slots, and markers that do not fit in the row's band are kept inside it.

<ExampleLink id="beeswarm/large" />

## Styling

- `marker.size` (px), `marker.color`, `marker.opacity` and `marker.line`; with
  `marker.colorscale`, markers are colored by their x value.
- `gap`: px kept between neighboring markers (default 1).
- `side`: `'both'` (default) spreads markers above and below the row, `'positive'` only above,
  `'negative'` only below.

## Interactivity

Placement is in screen pixels: markers keep their size and spacing at any zoom, and the swarm is
placed again when the axes' scale changes (not on pan). Hover and selection use the placed
positions, so they hit the marker you see.

## Performance notes

Markers are placed in x order, each at the free offset nearest its row. Up to 5,000 markers a row
are placed exactly: the offsets their neighbors block are merged into intervals (about 10 ms for
3,000 markers). Bigger rows use a slotted packing, half a diameter between slots, with a constant
time check per slot. A swarm never leaves its row band, just under half the row spacing: markers
that do not fit overlap at its edges, and a million markers in one row place in under a second.
Every marker of a trace is one instance of one draw call.

## Accessibility notes

The trace describes itself with its point and row counts and its range, and lists every row's
count, minimum, median and maximum in its data table.

## Attribute reference

See the [beeswarm attribute reference](/reference/beeswarm).

## Related charts

- [Strip plot](/charts/statistical/strip): random jitter instead of packing
- [Ridgeline](/charts/statistical/ridgeline): the density of many samples per row
- [Box plot](/charts/statistical/box): the summary without the points

## Plotly migration notes

Plotly.js has no beeswarm; the closest is a `box` or `violin` trace with `points: 'all'` and a
`jitter`, whose points can overlap. The same `x` / `y` rows carry over.
