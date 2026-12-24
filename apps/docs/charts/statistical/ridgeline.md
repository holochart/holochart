---
title: Ridgeline
description: Compare the distributions of many groups as overlapping density curves, one row per group.
status: complete
since: 0.1.0-alpha.1
chart: ridgeline
---

# Ridgeline

<ChartOverview />

## Overview

A ridgeline (a joyplot) draws one kernel density curve per group, each on its own row, the rows
overlapping so that a dozen or more distributions fit in the height of a few. Rows nearer the
bottom are drawn in front and hide the parts of the rows behind them. It shows how a distribution
shifts and changes shape across ordered groups (months, years, sizes) better than side-by-side
[violins](/charts/statistical/violin), which need a column each.

Ridgelines are not part of the full bundle. Add one import next to it, or register
`tracesDistributions` from `@mk7s/holochart-traces-stats` in a partial bundle:

```ts
import '@mk7s/holochart';
import '@mk7s/holochart/distributions';
```

Pick a different chart when:

- there are two to five groups and exact quartiles matter: use a [box plot](/charts/statistical/box)
  or a [violin](/charts/statistical/violin);
- the groups have no order: overlapping rows suggest one;
- there are only a few dozen samples per group: the curves smooth over the data; show the points
  with a [beeswarm](/charts/statistical/beeswarm).

## Minimal example

```ts
import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';

createChart(document.getElementById('chart')!, {
  data: [
    {
      type: 'ridgeline',
      x: [12.1, 13.4, 9.8 /* … one sample per entry */],
      y: ['Jan', 'Jan', 'Feb' /* … the row of each sample */],
      overlap: 1.8,
    },
  ],
});
```

<Example id="ridgeline/monthly-temperatures" />

## Data format

`x` holds the samples and `y` the row of each sample, usually a category; without `y` every sample
is in one row. Rows are ordered by their position on the y axis, so `yaxis.categoryorder` and
`categoryarray` set the order. Samples with a missing `x` or `y` are skipped.

## Variations

<ChartVariations />

### Basic

One trace with an `x` sample array and a `y` row value per sample; every distinct y value is a row, drawn as a filled density curve with an outline.

<ExampleLink id="ridgeline/basic" />

### Each row scaled on its own

`normalize: 'row'` makes every row's peak `overlap` rows tall, so a narrow distribution and a wide one show the same detail; heights no longer compare between rows.

<ExampleLink id="ridgeline/per-row-scale" />

### Bounded values, hard span

`spanmode: 'hard'` stops each curve at the row's smallest and largest sample, for values that cannot go past a bound, such as percentages.

<ExampleLink id="ridgeline/hard-span" />

### Many rows

Forty rows from a million samples. Rows above 4,000 samples are estimated from a binned pass, so calc stays linear in the sample count.

<ExampleLink id="ridgeline/many-rows" />

## Styling

- `overlap`: the tallest peak's height in rows (default 1.5).
- `normalize`: `'all'` (default) scales every row by the tallest peak of all rows, so heights
  compare; `'row'` makes every row's peak `overlap` rows tall.
- `bandwidth`: the kernel's bandwidth in x units for every row; by default each row gets
  Silverman's rule, as violins do. `spanmode: 'hard'` stops curves at the extreme samples.
- `fillcolor` fills every row; with `colorscale`, rows are colored along it from the bottom row to
  the top (`colorby: 'row'`) or by their median (`colorby: 'median'`).
- `line.color` and `line.width` outline each curve (white, 1.5 px by default).

## Interactivity

Hover reports the frontmost row under the pointer: its `y`, the pointer's `x`, the density there
(`%{density}`), and the row's `%{median}`, `%{n}` and `%{bandwidth}` for `hovertemplate`. Box and
lasso selection pick the samples inside, at their row's baseline.

## Performance notes

Each row's density is evaluated on 160 points. Rows of up to 4,000 samples are estimated exactly;
larger rows are binned first (1,024 bins over the row's span, then the kernel), so a row of a
million samples costs one pass over them. Every row is one fill and one outline (two draw calls a
row), the price of drawing front rows over back rows; a ridgeline reads best with tens of rows.

## Accessibility notes

The trace describes itself with its row and sample counts and the rows with the highest and
lowest median, and lists every row's count, minimum, median and maximum in its data table.

## Attribute reference

See the [ridgeline attribute reference](/reference/ridgeline).

## Related charts

- [Violin](/charts/statistical/violin): the same density, mirrored, one column per group
- [Beeswarm](/charts/statistical/beeswarm): every sample instead of a smooth curve
- [Histogram](/charts/statistical/histogram): binned counts of one distribution

## Plotly migration notes

Plotly.js has no ridgeline trace; Plotly users stack one-sided `violin` traces with `side:
'positive'` and a `width` above 1. Here the samples and their row go in one trace (`x` and `y`, as
for a horizontal violin), and the rows overlap and hide each other in order.
