---
title: Quiver
description: Arrows for a vector field, such as wind, currents, gradients, forces and displacements.
status: complete
chart: quiver
---

# Quiver <Since version="0.1.0-alpha.3" />

<ChartOverview />

## Overview

A quiver chart draws a vector field: one arrow per point, turned and sized by the vector there. Use
it for wind and currents, the gradient of a function, forces, or how far things moved.

The `quiver` trace takes a position (`x`, `y`) and a vector (`u`, `v`) per arrow. It is drawn on
ordinary axes, so it can share them with a [contour](/charts/scientific/contour) or
[scatter](/charts/basic/scatter) trace.

Pick a different chart when:

- the field is in 3D: use [cones](/charts/3d/cone) or [streamtubes](/charts/3d/streamtube);
- only the strength matters: use a [heatmap](/charts/scientific/heatmap);
- you count directions, not places: use a [wind rose](/charts/scientific/barpolar);
- a few arrows point at things: use [annotations](/reference/layout#annotations).

## Minimal example

```ts
import { createChart } from '@mk7s/holochart';

createChart(document.getElementById('chart')!, {
  data: [{ type: 'quiver', x: [0, 1, 0, 1], y: [0, 0, 1, 1], u: [1, 1, 0, -1], v: [0, 1, 1, 1] }],
});
```

The live example shows a flow that turns around the origin:

<Example id="quiver/basic" />

## Data format

- **`x` and `y`.** Arrays (plain or typed) of numbers, dates or categories; the shorter one wins. For
  evenly spaced arrows, `x0` and `dx` (or `y0` and `dy`) can stand in for one of them.
- **`u` and `v`.** The vector's part along x and along y. An array that is left out is 0 everywhere.
- **A grid** is a flat list too: repeat the x values for each y.
- **Missing values.** An arrow without a position is not drawn. One whose `u` or `v` is not a number
  counts as a vector of length 0, which has nothing to draw.

## Variations

<ChartVariations />

### Color by strength

Any colorscale attribute on `marker` (`colorscale`, `showscale`, `cmin`, …) colors each arrow by the
length of its vector and adds a colorbar. Give `marker.color` numbers to color by something else, such
as temperature:

<ExampleLink id="quiver/wind" />

### Over a contour

Arrows of the gradient cross the contour lines and point uphill:

<ExampleLink id="quiver/gradient" />

### Where the arrow sits

`anchor` puts the arrow's `'tail'` (the default), `'center'` or `'tip'` at its point:

<ExampleLink id="quiver/anchors" />

### Real lengths

With `lengthmode: 'raw'`, `u` and `v` are drawn in the units of the axes, so an arrow ends where the
thing it describes ends:

<ExampleLink id="quiver/raw-lengths" />

## Styling

- **Length.** By default, all arrows are scaled together so that the longest about fills the space
  between points. `lengthfactor` multiplies that, or the raw length.
- **Direction.** With `arrowref: 'data'` (the default) an arrow points from one place on the axes to
  another, so its angle depends on how the axes are stretched. With `arrowref: 'paper'` it is the
  angle on the screen: `u = v` always points at 45°. Use it when x and y have different units.
- **Color.** `marker.color` is one color, or a color or number per arrow. Several traces can share a
  colorscale through `marker.coloraxis`.
- **Lines and heads.** `marker.line.width` and `marker.line.dash` style the lines. `marker.arrowsize`
  scales the heads, which are never longer than 70% of their arrow.
- **Text.** `text` is drawn at each point, placed by `textposition` and styled by `textfont`.

## Interactivity

- **Hover.** The arrow nearest to the pointer shows its position and vector. `hoverinfo` takes the
  flags `x`, `y`, `u`, `v`, `text` and `name`. `hovertemplate` takes `%{u}` and `%{v}`, which
  `uhoverformat` and `vhoverformat` format.
- **Zoom.** Arrows with `arrowref: 'data'` grow with the axes; their heads and line widths stay the same
  size on the screen.
- **Selection.** `dragmode: 'select'` and `'lasso'` pick arrows by their point. The others fade, unless
  `selected` and `unselected` set colors, line widths or text colors.
- **Events.** Points in `hover`, `click` and `selected` events carry `u` and `v`:

```ts
chart.on('click', (e) => console.log(e.points.map((p) => [p.x, p.y, p.u, p.v])));
```

## Performance notes

- All arrows of a trace are one draw call. Panning only moves them. A zoom computes the arrows again on
  the CPU, because their heads keep their size, so its cost grows with the number of arrows.
- Arrows overlap long before that matters: a field that is finer than about 15 px per arrow reads
  better with every second or third point left out.
- In the script-tag build, `quiver` is part of the main script, `holochart.iife.min.js`.

## Accessibility notes

- **Screen readers:** the hidden description (see the [accessibility guide](/guides/accessibility))
  gives the number of arrows and where the longest vector is. The data table lists `x`, `y`, `u` and
  `v`.
- **Keyboard:** Tab moves into the plot area, and the arrow keys step through the points, each with its
  hover label.
- **Reading the chart:** say in the title or a colorbar title what the vectors are and their unit, since
  the axes don't show it.

## Attribute reference

See the [quiver attribute reference](/reference/quiver) for every trace attribute.

## Related charts

- [Cone](/charts/3d/cone): vectors in 3D
- [Contour](/charts/scientific/contour): the surface behind a gradient
- [Wind rose](/charts/scientific/barpolar): how often the wind blows from each direction

## Plotly migration notes

- Attribute names, defaults and drawing match Plotly's `quiver`.
- Plotly rounds a vector to whole pixels before it scales it, so arrows with small `u` and `v` can
  change direction or disappear, for example on date axes. Holochart doesn't round.
- On log axes, Holochart scales arrows to the spacing of the points in decades. Plotly uses their
  values, which makes arrows very long.
- `hoverinfo` without `u` or `v` leaves the vector out of the label. Plotly always shows it.
- For `figure_factory.create_quiver`, pass the same `x`, `y`, `u` and `v`; its `scale` is
  `lengthfactor` with `lengthmode: 'raw'`.
