---
title: Choosing an import
description: Which Holochart import to use in a bundled app, from the full bundle to the core plus one import per chart type, with what each one downloads.
status: complete
---

# Choosing an import

In an app with a bundler, start with `@mk7s/holochart`. When the download size matters and you know
which chart types you draw, import the core and those types instead. Both have the same functions
and draw the same charts.

| You want                                   | Import                                                       |
| ------------------------------------------ | ------------------------------------------------------------ |
| Everything, with nothing to think about    | `@mk7s/holochart` (or `@mk7s/holochart/all`, the same entry) |
| A smaller download, for the types you name | `@mk7s/holochart/core` and `@mk7s/holochart/<type>`          |
| Existing Plotly.js code to keep working    | [`@mk7s/holochart/plotly`](/getting-started/from-plotly)     |
| To pick single components and themes, too  | [The partial packages](#going-further-with-partial-packages) |
| No bundler: a page with a `<script>` tag   | [The script-tag build](/getting-started/html)                |

## The full bundle

```ts
import { createChart } from '@mk7s/holochart';

createChart(el, { data: [{ type: 'scatter', y: [1, 3, 2] }] });
```

It registers every 2D and 3D chart type that is built in. A figure can then come from anywhere,
such as a server or a user, and its trace types are there. [Express](/express/) and the bundle's
trace helpers are also only here.

## The core and the types you use

`@mk7s/holochart/core` has the chart functions, every component (axes, legend, annotations,
the modebar and so on), the themes and the colorscales, but no chart type. Each type is an import
of its own, named after its `type`, that registers it:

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

### The types

| Family                | Imports, after `@mk7s/holochart/`                                                                  |
| --------------------- | -------------------------------------------------------------------------------------------------- |
| Basic                 | `bar`, `pie`, `scatter`, `table`                                                                   |
| Statistical           | `box`, `histogram`, `histogram2d`, `histogram2dcontour`, `parcats`, `parcoords`, `splom`, `violin` |
| Scientific and polar  | `barpolar`, `contour`, `heatmap`, `image`, `scatterpolar`                                          |
| Financial             | `candlestick`, `funnel`, `funnelarea`, `indicator`, `ohlc`, `waterfall`                            |
| Hierarchical and flow | `icicle`, `sankey`, `sunburst`, `treemap`                                                          |
| 3D                    | `bar3d`, `cone`, `isosurface`, `mesh3d`, `scatter3d`, `streamtube`, `surface`, `volume`            |

A type brings what it needs with it: the 3D types register the 3D scene, and the polar types the
polar axes.

### Maps, graphs and decision trees

Neither the full bundle nor the core has these. Add them to either one with their own import:
`@mk7s/holochart/geo` ([maps](/fundamentals/maps)), `@mk7s/holochart/map` (tile maps),
`@mk7s/holochart/graph` ([network graphs](/fundamentals/graphs)),
`@mk7s/holochart/decisiontree` and `@mk7s/holochart/distributions`.

## What each one downloads

JavaScript for the first chart, minified and gzipped, measured on 2026-12-24. three.js comes on top
and is the same for all of them.

| Import               | Size   |
| -------------------- | ------ |
| `@mk7s/holochart`    | 516 kB |
| `core` alone         | 197 kB |
| `core` + `pie`       | 213 kB |
| `core` + `bar`       | 217 kB |
| `core` + `treemap`   | 226 kB |
| `core` + `scatter`   | 226 kB |
| `core` + `scatter3d` | 248 kB |
| `core` + `heatmap`   | 255 kB |

Types share code, so a second type usually adds less than its row suggests. Parts that most charts
don't need, such as image export, load later on demand in every setup.

## Going further with partial packages

The core always includes every component and theme. To leave some out, register modules yourself
from `@mk7s/holochart-runtime`, `@mk7s/holochart-components` and the trace packages; see
[Smaller bundles with partial packages](/getting-started/installation#smaller-bundles-with-partial-packages).
