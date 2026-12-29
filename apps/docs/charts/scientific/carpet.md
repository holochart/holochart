---
title: Carpet
description: Curved axes for functions of two variables, such as aircraft performance, engine maps and material properties.
status: complete
chart: carpet
---

# Carpet <Since version="0.1.0-alpha.3" />

<ChartOverview />

## Overview

A carpet plot shows how a result depends on two variables at once. It draws a grid with one set of
lines for each value of the first variable, `a`, and one for each value of the second, `b`. Readers
find the two lines they need, and read the result where they cross. Engineers use carpets for wing and
engine performance, and for the strength of composite materials.

The `carpet` trace is that grid with its two axes: lines, labels and titles. `scattercarpet` puts
points, lines and areas on it, placed by their values of `a` and `b`, and `contourcarpet` draws the
contours of a third quantity over it. Carpets lie on ordinary x and y
axes, so they can share them with a [scatter](/charts/basic/scatter) trace too.

Pick a different chart when:

- readers need the pattern, not exact values: use a [contour](/charts/scientific/contour) or
  [heatmap](/charts/scientific/heatmap) with the two variables as x and y;
- one of the variables has only a few values: use one [line](/charts/basic/line) for each;
- your readers have not met carpet plots before: they take practice to read.

## Minimal example

```ts
import { createChart } from '@mk7s/holochart';

createChart(document.getElementById('chart')!, {
  data: [
    {
      type: 'carpet',
      a: [4, 5, 6],
      b: [1, 2, 3],
      // A row for each b, with a value for each a.
      y: [
        [2, 3.5, 4],
        [3, 4.5, 5],
        [5.5, 6.5, 7.5],
      ],
    },
  ],
});
```

The live example shows the lift and drag of a wing for each angle of attack and flap setting:

<Example id="carpet/basic" />

## Data format

- **`a` and `b`.** The values of the two variables, ascending or descending: numbers, dates or
  category names. Each needs at least two. For evenly spaced values, `a0` and `da` (or `b0` and `db`)
  can stand in for one.
- **`x` and `y`.** Where each point of the grid is: nested arrays with a row for each `b` and a value
  for each `a`.
- **Flat lists.** With one entry per point in `a`, `b`, `y` and (if used) `x`, points can come in any
  order.
- **Without `x`** the grid is slanted, and only the height of a point means something. See
  [cheater plots](#cheater-plots).
- **Missing values** (`null` in `x` or `y`) are filled in smoothly from the points around them.

A `scattercarpet` trace takes one `a` and one `b` per point, in any order, and `null` for a gap. With
more than one carpet in the figure, give each a name in its `carpet` attribute, and the same name to the
traces on it. Without a match, a trace goes on the first carpet.

A `contourcarpet` trace takes its values in `z`: nested arrays with a row for each `b` and a value for each
`a` of the carpet, or a flat list if the carpet has flat lists. To use another grid than the carpet's, give
the trace its own `a` and `b`. Missing values are filled in from the ones around them.

## Variations

<ChartVariations />

### Points and lines

`scattercarpet` has the modes, markers, lines and text of [scatter](/charts/basic/scatter), with `a` and
`b` in place of `x` and `y`:

<ExampleLink id="carpet/operating-points" />

### Filled regions

`fill: 'toself'` fills the shape of a line, for example a range that is safe or economical. Lines go
straight from point to point. To follow a curved line of the grid, give a few more points along it:

<ExampleLink id="carpet/filled-region" />

### Contours

`contourcarpet` shows a third quantity over the two variables. It takes the levels, colors and labels
of [contour](/charts/scientific/contour), except for `coloring: 'heatmap'`:

<ExampleLink id="carpet/contours" />

### Limits

With `contours.type: 'constraint'`, the trace shades the part of the carpet that breaks a condition.
`operation` and `value` say what is allowed:

<ExampleLink id="carpet/limits" />

### Cheater plots

When there is one result per pair of values, leave `x` out. Holochart shifts each row a bit to the
side, so that the lines of the grid don't lie on top of each other, and hides the x axis.
`cheaterslope` sets how far the rows shift, and in which direction:

<ExampleLink id="carpet/cheater" />

### Names and dates

The axes of a carpet can hold category names and dates. Set `smoothing: 0` for straight lines between
values that have nothing in between:

<ExampleLink id="carpet/categories" />

### Lines at round values

By default each given value has a grid line. With `tickmode: 'linear'`, lines go at `tick0` and every
`dtick` from there, and `minorgridcount` adds thinner ones between them:

<ExampleLink id="carpet/styled-axes" />

### A grid of your own

A carpet can draw any coordinate system that you can compute. Turn labels and lines off to leave only
the grid, and put other traces on top:

<ExampleLink id="carpet/flow-grid" />

## Styling

`aaxis` and `baxis` style the two axes. The lines of `aaxis` are those where `a` stays the same.

- **Which lines.** `arraydtick: 2` draws a line at every second given value, from `arraytick0` on.
- **Curves.** `smoothing` goes from 0 (straight lines) to 1.3; the default, 1, is a smooth curve through
  the points.
- **Lines.** `gridcolor`, `gridwidth` and `griddash` style the grid lines, and the same names with
  `minor` in front the minor ones. `startline` and `endline` are the outer edges of the grid.
- **Labels.** `showticklabels` puts them at the `'start'` or `'end'` of the lines, at `'both'`, or at
  `'none'`. They take the usual `tickformat`, `tickprefix`, `ticksuffix` and `tickfont`.
- **Color.** `aaxis.color` colors everything on that axis; `color` on the trace colors the lines of both.
- **Order.** Carpets are drawn over bars and heatmaps and under lines and markers. `zorder` changes that.
- **Edges.** Markers and text outside the carpet are hidden, and lines stop at its edge. Fills go on past
  it.
- **Contours** are drawn under the lines of the carpet and end at its edge. Where their own grid is smaller
  than the carpet, the color of the outermost band goes on to the edge.

## Interactivity

- **Zoom and pan** work as on any x and y axes. Labels and titles keep their size and their distance from
  the grid, and turn with its lines.
- **Hover.** A carpet is a pair of axes, so it has no hover labels of its own. Those of `scattercarpet`
  show `a`, `b` and y. They call an axis by its `labelprefix` without the equals sign (`'speed = '` gives
  `speed`), or by its title if the prefix is empty. `labelsuffix` adds a unit. In a `hovertemplate`, use
  `%{a}`, `%{b}` and `%{y}`.
- **Selection and events.** Box and lasso selection work on the points of `scattercarpet`, and event data
  has their `a` and `b`.
- **Contours** have no hover labels. Label the lines with `contours.showlabels`, or keep the colorbar.
- `scattercarpet` traces, constraint contours and contours with `coloring: 'none'` have legend entries. A
  carpet has none, and other contours have a colorbar.

## Performance notes

- All lines of one kind are one draw call. A pan only moves them; a zoom also places the labels again.
- In the script-tag build, `carpet` and `scattercarpet` have a file of their own,
  `holochart-carpet.iife.min.js`, which the main script loads when a figure needs it. `contourcarpet` is in
  `holochart-contourcarpet.iife.min.js`, and also needs `holochart-stats.iife.min.js`.
- With `@mk7s/holochart-runtime` and your own module list, register `...carpetTraces` from
  `@mk7s/holochart-traces-sci`. They are not part of `sciTraces`.

## Accessibility notes

- **Screen readers:** the hidden description (see the [accessibility guide](/guides/accessibility))
  gives the size of the grid and the range of each axis, by its title. For `scattercarpet` it gives the
  ranges of the points, and a table of them. For `contourcarpet` it gives the levels and where the highest
  and lowest values are.
- **Keyboard:** a carpet has no points to stop at. The arrow keys step through the traces drawn with it.
- **Reading the chart:** give both axes a title and a unit in the labels, since the grid itself doesn't
  say which lines belong to which variable. A color per axis helps too.

## Attribute reference

See the attribute references of [carpet](/reference/carpet),
[scattercarpet](/reference/scattercarpet) and [contourcarpet](/reference/contourcarpet) for every trace
attribute.

## Related charts

- [Contour](/charts/scientific/contour): one value over two variables, as lines of equal height
- [Ternary](/charts/scientific/ternary): three components with a constant sum
- [Surface](/charts/3d/surface): one value over two variables, in 3D

## Plotly migration notes

- Attribute names, defaults and drawing match Plotly's `carpet`, `scattercarpet` and `contourcarpet`.
- Contours bend with a curved carpet even with `line.smoothing: 0`. Plotly draws straight lines there.
- `text` and `hovertext` of `contourcarpet` have no effect in Plotly, and are not there in Holochart.
- Hover labels of `scattercarpet` write values as the axes do. Plotly gives each three decimals.
- `a0`, `da`, `b0` and `db` work when `a` or `b` is missing. Plotly draws nothing then.
- Dates and category names work as `a` and `b`. On a log axis, lines curve on the axis' own scale.
- With `smoothing: 0` on `baxis` only, Plotly's grid lines miss the given points. Holochart's go through
  them.
- The settings of Plotly's `aaxis` and `baxis` that have no effect there, such as `range`, `nticks` and
  `tickvals`, are not accepted.
