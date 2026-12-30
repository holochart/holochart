---
title: Choosing an import
description: Which Holochart import to use in a bundled app, from the full bundle to the core plus one import per chart type, with what each one downloads.
status: complete
---

# Choosing an import

In an app with a bundler, start with `@mk7s/holochart`. When the download size matters, import the
core and the chart types you draw, or let `@mk7s/holochart/auto` load the types your figures use.
They all have the same chart functions and draw the same charts.

| You want                                             | Import                                                          |
| ---------------------------------------------------- | --------------------------------------------------------------- |
| Everything, with nothing to think about              | `@mk7s/holochart` (or `@mk7s/holochart/all`, the same entry)    |
| A smaller download, for the types you name           | `@mk7s/holochart/core` and `@mk7s/holochart/<type>`             |
| A smaller download, for figures you don't know ahead | `@mk7s/holochart/auto` <Since inline version="0.1.0-alpha.3" /> |
| Existing Plotly.js code to keep working              | [`@mk7s/holochart/plotly`](/getting-started/from-plotly)        |
| To pick single components and themes, too            | [The partial packages](#going-further-with-partial-packages)    |
| No bundler: a page with a `<script>` tag             | [The script-tag build](/getting-started/html)                   |

## The full bundle

```ts
import { createChart } from '@mk7s/holochart';

createChart(el, { data: [{ type: 'scatter', y: [1, 3, 2] }] });
```

It registers every 2D and 3D chart type that is built in. A figure can then come from anywhere,
such as a server or a user, and its trace types are there. [Express](/express/) and the bundle's
trace helpers are also only here.

## The core and the types you use

`@mk7s/holochart/core` has the chart functions, axes, titles and the modebar, but no chart type.
Each type is an import of its own, named after its `type`, that registers it:

```ts
import { createChart } from '@mk7s/holochart/core';
import '@mk7s/holochart/scatter';
import '@mk7s/holochart/bar';

createChart(el, {
  data: [
    { type: 'scatter', y: [1, 3, 2] },
    { type: 'bar', y: [2, 1, 2] },
  ],
});
```

Importing the full bundle and the core on one page is safe: they register the same modules.

A trace whose type you did not import is left out of the chart, and the console names it
([Unknown trace type](/guides/troubleshooting#unknown-trace-type)). TypeScript finds it earlier:
the figure type of the core takes only the types your program imports.

<!-- docs-gates: no-typecheck -->

```ts
import { createChart } from '@mk7s/holochart/core';
import '@mk7s/holochart/scatter';

createChart(el, { data: [{ type: 'pie', values: [1, 2] }] }); // Type error: no `pie` import
```

If your app has no type import yet, figures of the core accept every built-in type.

### What loads when a figure uses it

The other components (legend, colorbar, annotations, shapes, images, menus, sliders and range
controls), the [themes](/fundamentals/styling-themes), the named color scales and
[time zones](/fundamentals/dates-time-series#time-zones) are part of the core too, but they are not in the first download. A chart fetches the ones its figure uses, then draws.
`chart.ready` and the promises of updates wait for them, so your code stays the same. A line chart
with one trace fetches none of them; a second trace brings the legend.

To fetch them ahead, for example before a page goes offline, call `preload`:

```ts
import { preload } from '@mk7s/holochart/core';

await preload(['legend', 'themes']); // or preload() for all of them
```

Functions that look a name up right away, such as `getColorscale('Thermal')`, find it after
`preload(['colors'])` or once a chart has used one.

### Checking figures

`validate` and `plotSchema` have an entry of their own, because a check needs every component:

```ts
import { registry } from '@mk7s/holochart/core';
import '@mk7s/holochart/scatter';
import { validate } from '@mk7s/holochart/validate';

const issues = validate([{ type: 'scatter', y: [1, 3, 2] }], {}, registry.core);
```

`repairFigure(figure, registry.core)`, from the same entry, applies the fixes the issues carry and
returns a repaired copy (see [Errors](/reference/errors)).

The check knows the chart types your app imports. Leave it out of the page your users load: its
import brings every component and theme.

### The types

| Family                | Imports, after `@mk7s/holochart/`                                                                                                       |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Basic                 | `bar`, `pie`, `quiver`, `scatter`, `table`                                                                                              |
| Statistical           | `box`, `histogram`, `histogram2d`, `histogram2dcontour`, `parcats`, `parcoords`, `splom`, `violin`                                      |
| Scientific and polar  | `barpolar`, `carpet`, `contour`, `contourcarpet`, `heatmap`, `image`, `scattercarpet`, `scatterpolar`, `scattersmith`, `scatterternary` |
| Financial             | `candlestick`, `funnel`, `funnelarea`, `indicator`, `ohlc`, `waterfall`                                                                 |
| Hierarchical and flow | `icicle`, `sankey`, `sunburst`, `treemap`                                                                                               |
| 3D                    | `bar3d`, `cone`, `isosurface`, `mesh3d`, `scatter3d`, `streamtube`, `surface`, `volume`                                                 |

A type brings what it needs with it: the 3D types register the 3D scene, and the polar types the
polar axes.

### Maps, graphs and decision trees

Neither the full bundle nor the core has these. Add them to either one with their own import:
`@mk7s/holochart/geo` ([maps](/fundamentals/maps)), `@mk7s/holochart/map` (tile maps),
`@mk7s/holochart/graph` ([network graphs](/fundamentals/graphs)),
`@mk7s/holochart/decisiontree` and `@mk7s/holochart/distributions`.

## Load what each figure uses

<Since version="0.1.0-alpha.3" />

`@mk7s/holochart/auto` is the core, and it loads the chart types too:

```ts
import { createChart } from '@mk7s/holochart/auto';

const chart = createChart(el, {
  data: [{ type: 'candlestick', open: [10, 12], high: [14, 13], low: [9, 8], close: [12, 9] }],
});
await chart.ready;
```

Use it for figures that come from a server or a user. Your bundler gives the chart types files of
their own. A figure fetches the ones it needs before its first draw, and an update that brings a new
type does the same. `chart.ready` and the promises of updates wait for them.

It has every type of the full bundle, plus maps, network graphs, decision trees and distributions.
Tile maps need MapLibre in your app, so import `@mk7s/holochart/map` for them.
[Express](/express/) and the bundle's trace helpers are not in it.

`preload` takes chart types here as well as the core's parts, so a page can start early:

```ts
import { preload } from '@mk7s/holochart/auto';

await preload(['heatmap', 'colorbar']); // or preload() for everything
```

When you know your chart types, naming them with the core downloads a little less: an app's bundler
can then drop the shared helpers they don't use.

[`@mk7s/holochart/plotly`](/getting-started/from-plotly#or-change-only-the-import) and the
[`<holo-chart>` element](/guides/frameworks#web-component) load chart types this way.

## What each one downloads

JavaScript for the first chart, minified and gzipped, measured on 2026-12-25. three.js comes on top
and is the same for all of them.

| Import               | Size   |
| -------------------- | ------ |
| `@mk7s/holochart`    | 503 kB |
| `core` alone         | 144 kB |
| `core` + `pie`       | 155 kB |
| `core` + `heatmap`   | 161 kB |
| `core` + `treemap`   | 162 kB |
| `core` + `bar`       | 163 kB |
| `core` + `scatter`   | 173 kB |
| `core` + `scatter3d` | 188 kB |

With `auto`, the page downloads 168 kB before any figure. A first `pie` chart brings that to 176 kB,
a `bar` chart to 186 kB, a `heatmap` to 191 kB, a `scatter` chart to 192 kB and a `surface` to
208 kB.

Types share code, so a second type usually adds less than its row suggests. Parts that most charts
don't need, such as image export, load later on demand in every setup. The code for hover, clicks,
zoom and pan (14 kB) loads as soon as the chart is drawn; what a reader does before it arrives is
kept and handled then. With the core, a legend adds
about 19 kB when a chart first shows one.

## Going further with partial packages

To choose every component and theme yourself, or to load none on demand, register the modules
from `@mk7s/holochart-runtime`, `@mk7s/holochart-components` and the trace packages; see
[Smaller bundles with partial packages](/getting-started/installation#smaller-bundles-with-partial-packages).
