---
title: Installation
description: Install Holochart from npm or a script tag, set up Python and Jupyter from source, choose partial bundles, and check package availability.
status: complete
---

# Installation

<InstallStatus />

Choose [npm](#install-from-npm), a [script tag](#use-a-script-tag),
[Python / Jupyter](#python-and-jupyter-from-source) or a
[source checkout](#build-from-source). Holochart is in alpha: the commands below pin the exact
version, because APIs can change between 0.x releases.

## Install from npm

Install the runtime, the components and the trace packages your charts use. A page then loads only
the chart types it draws:

```sh
npm install @mk7s/holochart-runtime@0.1.0-alpha.2 \
  @mk7s/holochart-components@0.1.0-alpha.2 \
  @mk7s/holochart-traces-basic@0.1.0-alpha.2 \
  three@0.187.0
# pnpm and yarn: the same packages with `pnpm add` or `yarn add`
```

```ts
import { createChart, register } from '@mk7s/holochart-runtime';
import { builtinComponents } from '@mk7s/holochart-components';
import { bar, scatter } from '@mk7s/holochart-traces-basic';

// Once, before the first chart: the trace types you use, and the axes, titles, legends and so on.
register(scatter, bar, ...builtinComponents);

createChart(document.getElementById('chart')!, {
  data: [{ type: 'scatter', x: [1, 2, 3], y: [4, 1, 7] }],
});
```

[Smaller bundles with partial packages](#smaller-bundles-with-partial-packages) lists the other
packages and shows how to trim further.

`three` is a [peer dependency](#why-three-is-a-peer-dependency), so it is installed beside
Holochart. The packages are ESM-only; use them with a bundler such as Vite, webpack or Rollup.

### The full bundle

`@mk7s/holochart` registers every built-in 2D and 3D chart type when you import it, so there is
nothing to register. It suits prototypes, tutorials and apps that draw figures they don't know in
advance:

```sh
npm install @mk7s/holochart@0.1.0-alpha.2 three@0.187.0
# or: pnpm add @mk7s/holochart@0.1.0-alpha.2 three@0.187.0
# or: yarn add @mk7s/holochart@0.1.0-alpha.2 three@0.187.0
```

```ts
import { createChart } from '@mk7s/holochart';

createChart(document.getElementById('chart')!, {
  data: [{ type: 'scatter', x: [1, 2, 3], y: [4, 1, 7] }],
});
```

The [first-chart tutorial](/getting-started/first-chart) and the other examples on this site import
the full bundle.

### What each choice downloads

JavaScript loaded before the first chart, in `0.1.0-alpha.2`, minified and gzipped with esbuild.
three.js is counted separately because your app may already load it. Fonts and rarely used
features load later, when a chart needs them.

| Import                    | Holochart | With three.js |
| ------------------------- | --------: | ------------: |
| The partial example above |    241 kB |        381 kB |
| The full bundle           |    484 kB |        624 kB |

### Bundler notes

Install every Holochart package at the same version.

The Rollup fixture shows how to resolve browser dependencies, handle CommonJS modules, and emit
Holochart's module workers as separate chunks.
[Fixture config](https://github.com/holochart/holochart/blob/main/tests/package/fixtures/rollup/rollup.config.js),
[worker URL helper](https://github.com/holochart/holochart/blob/main/tests/package/fixtures/shared/worker-urls.js),
[Rollup file URLs](https://rollupjs.org/plugin-development/#file-urls).

With Parcel 2, enable package exports in the project root's `package.json` so subpaths such as
`@mk7s/holochart/graph` resolve. In a workspace, put this setting next to the lockfile.
[Parcel dependency resolution](https://parceljs.org/features/dependency-resolution/#enabling-package-exports).

### Why three is a peer dependency

Holochart renders with [three.js](https://threejs.org), and it does not bundle its own copy
([ADR-003](https://github.com/holochart/holochart/blob/main/docs/adr/003-three-peer-dependency.md)).
Your app keeps a single `three` instance. That matters for two reasons:

- Your bundle does not carry two copies of three.
- three.js objects you create (meshes, materials, vectors) are the same classes Holochart uses, so
  you can add them to a chart's scene without `instanceof` checks failing.

The install commands on this page pin the `three` version that the release was tested with. To see
the whole range that the newest release accepts, run
`npm view @mk7s/holochart peerDependencies.three`.

<span id="build-from-source-today"></span>

## Build from source

Contributors, and anyone who wants the Python bridge before it is on PyPI, build from a clone.
Run these commands in a **terminal**, not a notebook cell. You need Git, Node.js **22 or newer**,
and the repository's pinned **pnpm 11.15.1**. Check `node --version` and `pnpm --version` first.
If pnpm is missing, install it:

```sh
npm install --global pnpm@11.15.1
```

An existing Corepack-managed pnpm can also use the repository's `packageManager` pin; enable
Corepack if needed. Then clone and build:

```sh
git clone https://github.com/holochart/holochart.git
cd holochart
pnpm install
pnpm build:packages
```

Keep this terminal in the repository root (`holochart/`) for every relative path below. The
clone contains every package, including the Python bridge (`packages/holochart-py`), maps
(`packages/traces-geo`) and network graphs (`packages/traces-graph`). The build creates both
browser scripts; installing the Python package before building them reports missing assets.

## Try it from the monorepo

After the common source build above, start the browser sandbox from the repository root:

```sh
pnpm dev
```

Open the local URL printed by Vite. The sandbox has an example picker; append
`?example=scatter3d/basic` to its URL to open a specific example. The examples import
`@mk7s/holochart` through the workspace, so nothing is installed from the registry. Use the
[first-chart tutorial](/getting-started/first-chart) to learn the browser API, then explore the
[gallery](/gallery/). Stop the development server with Ctrl+C.

## Python and Jupyter from source

::: warning Not on PyPI yet
`holochart-py` has not been released to PyPI, so `pip install holochart-py` does not work. Until
it is, install it from a clone of the repository, as below. The bridge on `main` is built and
tested in CI on every change.
:::

You need **Python 3.10 or newer**, Git, Node.js 22+ and pnpm 11.15.1. The following commands
are for macOS/Linux terminals, run in the clone from [Build from source](#build-from-source).
Use a separate virtual environment so the notebook kernel and package installation share one
Python executable:

```sh
cd holochart
pnpm install
pnpm build:packages
python3 -m venv .venv-holochart
source .venv-holochart/bin/activate
python -m pip install 'packages/holochart-py[plotly]' jupyterlab ipykernel
python -m ipykernel install --user --name holochart --display-name "Python (Holochart)"
python -m jupyterlab
```

On Windows PowerShell, create the environment with `py -3 -m venv .venv-holochart`, then
activate it with `.\.venv-holochart\Scripts\Activate.ps1` before running the remaining
`python` commands. Git and Node/pnpm are needed for the source build on either platform.

In JupyterLab, create a notebook and select **Python (Holochart)** as its kernel. In VS Code or
another notebook editor, select the same kernel or the `.venv-holochart` interpreter. Run this
in a **notebook cell** to check the environment:

```python
import sys
import holochart

print(sys.executable)  # Must be the .venv-holochart environment's Python.
print(holochart.__file__)
```

Then run the [notebook chart examples](/guides/notebooks#existing-plotly-figures). They need a
widget manager and a WebGL2-capable browser. Installing `holochart-py` does not change Plotly's
renderer automatically: register it once per kernel as shown in that guide.

### Install into an existing notebook kernel

Build the browser assets in a terminal first. For an existing kernel, use **`%pip` in a
notebook cell**; it installs into the active kernel rather than an unrelated shell Python.
This also needs the clone described above. Replace the absolute path with its path:

```python
%pip install '/absolute/path/to/holochart/packages/holochart-py[plotly]'
```

Restart the kernel after this installation (or after reinstalling/upgrading the bridge), then
rerun imports and renderer registration. If the output is blank after an asset change, also
reload the notebook page and rerun the display cell. When frontend code changes, repeat
`pnpm build:packages` in the repository root and reinstall the Python package to embed the new
assets; restarting alone does not update an installed wheel.

### What a built Python wheel needs

A built wheel contains the matching browser scripts and default fonts. Installing that wheel
needs Python and a notebook widget manager; **it does not need npm, Node, or a CDN**. The source
build above needs Node/pnpm to create those assets once. A verified PyPI release will expose
its own quick-install command in the availability panel independently of npm.

## Smaller bundles with partial packages

For most apps `@mk7s/holochart/core` with one import per chart type is enough:
see [Choosing an import](/getting-started/choosing-an-import). The packages below also let you
choose components and themes.

Register the trace types and components you use, from packages at the same version as each other.
`@mk7s/holochart` does this for every built-in 2D and 3D trace, component and theme.

```ts
import { createChart, register } from '@mk7s/holochart-runtime';
import { builtinComponents } from '@mk7s/holochart-components';
import { bar, scatter } from '@mk7s/holochart-traces-basic';

// The trace types you use, plus the components that draw axes, titles, legends, colorbars,
// annotations, shapes, the modebar, sliders and menus.
register(scatter, bar, ...builtinComponents);

const chart = createChart(el, {
  data: [
    { type: 'scatter', x: [1, 2, 3], y: [3, 1, 2], name: 'A' },
    { type: 'bar', x: [1, 2, 3], y: [1, 2, 1.5], name: 'B' },
  ],
  layout: { title: { text: 'A partial bundle' } },
});
```

Without `builtinComponents` the traces still draw, with hover labels, but there are no axes,
title or legend. To save more, register single components instead (`axesComponent`,
`legendComponent`, `titleComponent`, …).

The default look (the `holochart` template), `plotly-classic` and `none` are built in. Other named
themes and the extra named colorscales and palettes are opt-in:

```ts
import { register } from '@mk7s/holochart-runtime';
import { registerBuiltinColors } from '@mk7s/holochart-core';
import { builtinThemes, defineTheme } from '@mk7s/holochart-themes';

register(defineTheme('plotly_dark')); // one theme, or all of them: register(...builtinThemes)
registerBuiltinColors(); // cmocean, CARTO and ColorBrewer colorscales, qualitative palettes
```

The packages are:

| Package                          | Contents                                                                                                                                                                                       |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@mk7s/holochart`                | Full bundle: re-exports and registers everything, 2D and 3D, with Express as `express`                                                                                                         |
| `@mk7s/holochart-runtime`        | `createChart`, `newPlot`, the update API, events, and registration                                                                                                                             |
| `@mk7s/holochart-core`           | Figure model, attribute schema, validation, defaults, update planning                                                                                                                          |
| `@mk7s/holochart-render`         | three.js engine: renderer, viewports, GPU primitives, picking                                                                                                                                  |
| `@mk7s/holochart-components`     | Axes, legend, colorbar, annotations, shapes, hover labels, modebar, sliders and menus (`builtinComponents`)                                                                                    |
| `@mk7s/holochart-traces-basic`   | Basic traces: scatter, bar, pie, table, quiver (`basicTraces`)                                                                                                                                 |
| `@mk7s/holochart-traces-stats`   | Statistical traces: histogram, histogram2d, histogram2dcontour, box, violin, splom, parcoords, parcats (`statsTraces`)                                                                         |
| `@mk7s/holochart-traces-sci`     | Scientific traces: heatmap, contour, image, polar scatterpolar, barpolar, scatterternary (`sciTraces`), carpet, scattercarpet and contourcarpet (`carpetTraces`), scattersmith (`smithTraces`) |
| `@mk7s/holochart-traces-finance` | Financial traces: ohlc, candlestick, waterfall, funnel, funnelarea, indicator (`financeTraces`)                                                                                                |
| `@mk7s/holochart-traces-hier`    | Hierarchical and flow traces: sunburst, treemap, icicle, sankey (`hierTraces`)                                                                                                                 |
| `@mk7s/holochart-traces-3d`      | The 3D scene and 3D traces: scatter3d, surface, mesh3d, cone, streamtube, isosurface, volume, bar3d (`traces3d`)                                                                               |
| `@mk7s/holochart-traces-geo`     | [Maps](/fundamentals/maps): the geo subplot, scattergeo, choropleth (`tracesGeo`). Not in the full bundle (see below)                                                                          |
| `@mk7s/holochart-traces-graph`   | [Network graphs](/fundamentals/graphs): graph, chord (`tracesGraph`), graph3d (`tracesGraph3d`), layouts and data helpers. Not in the full bundle (see below)                                  |
| `@mk7s/holochart-express`        | [Express](/express/): Plotly Express-style charts from tabular data                                                                                                                            |
| `@mk7s/holochart-themes`         | Built-in templates, palettes, and colorscales                                                                                                                                                  |
| `@mk7s/holochart-locales`        | [Locales](/fundamentals/locales): UI strings, month names, number and date formats, one module per locale                                                                                      |

Each trace package exports its trace types one by one and as a list to register at once
(`register(...basicTraces, ...traces3d)`). The 3D traces also need the scene, which `traces3d`
includes.

Maps and network graphs are the two families the full bundle leaves out, so that apps without a
map or a network do not download them. With the full bundle, add one import for each; in a
partial bundle, register `tracesGeo` or `tracesGraph` like any other list:

```ts
import * as Holochart from '@mk7s/holochart';
import '@mk7s/holochart/geo'; // registers @mk7s/holochart-traces-geo
import '@mk7s/holochart/graph'; // registers @mk7s/holochart-traces-graph
```

The map data (coastlines, countries) is part of that package and loads on demand; see
[Maps](/fundamentals/maps#what-the-data-costs) for what it costs. The graph package has the
`graph`, `chord` and `graph3d` traces with their layouts; see
[Network graphs](/fundamentals/graphs#adding-the-package).

<span id="use-a-script-tag-cdn"></span>
<span id="browser-bundles-from-source"></span>

## Use a script tag

For plain HTML, load the classic build from a CDN. Pin the exact version: a range such as
`@0.1` does not match pre-releases.

```html
<!doctype html>
<html lang="en">
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Holochart from a script tag</title>
  <div id="chart" style="width: 100%; height: 400px"></div>
  <script src="https://cdn.jsdelivr.net/npm/@mk7s/holochart@0.1.0-alpha.2/dist/holochart.iife.min.js"></script>
  <script>
    const chart = Holochart.createChart(document.getElementById('chart'), {
      data: [{ type: 'scatter', x: [1, 2, 3], y: [4, 1, 7] }],
      config: { responsive: true },
    });
  </script>
</html>
```

In a build with family companions <Since inline version="0.1.0-alpha.1" />, basic charts run from the core script, which loads other trace
families from the same directory when a figure needs them. To start a companion download before
you have the figure, call `Holochart.preload(['heatmap'])`. Use `holochart-all.iife.min.js` when
you need one standalone script, with the full default fonts and geo data embedded. The smaller
core embeds the regular Latin subset and loads additional font files from beside the script as
needed. For
[3D scenes](/fundamentals/3d-scenes), add this script **after the main one** and before your
chart code, from the same version. The all-in-one script already includes it.

```html
<script src="https://cdn.jsdelivr.net/npm/@mk7s/holochart@0.1.0-alpha.2/dist/holochart-3d.iife.min.js"></script>
```

The script-tag build bundles its own three.js; use the npm packages with a bundler when your
application needs to share three.js objects with Holochart.

Maps and network graphs work too, each from its own files next to the core script:

| Charts                                             | What to load                                                                       |
| -------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `graph`, `chord`, `decisiontree`                   | Nothing: the core loads `holochart-graph.iife.min.js` when a figure needs it       |
| `graph3d`                                          | `holochart-3d.iife.min.js` after the core, which then loads the graph part itself  |
| Tile maps such as `scattermap` and `choroplethmap` | Nothing: the core loads `holochart-map.iife.min.js`, and MapLibre from `maplibre/` |
| `scattergeo` and `choropleth`                      | `holochart-geo.iife.min.js` after the core                                         |

The all-in-one script includes the geographic maps, but not network graphs or tile maps.

### Host the scripts yourself

To serve the scripts from your own origin, copy the **whole `dist` directory** of
`@mk7s/holochart` (from `node_modules`, or from `packages/holochart/dist` after a
[source build](#build-from-source)). The fonts and on-demand scripts, such as the colorbar and
legend views, load from the same directory as the main script.

```sh
mkdir -p preview
cp -R node_modules/@mk7s/holochart/dist/. preview/
```

Then use `./holochart.iife.min.js` and `./holochart-3d.iife.min.js` as the script URLs, and serve
the directory over HTTP: loading through `file://` can prevent the font requests.

```sh
python3 -m http.server 8000 --directory preview
```

## Use with a framework

There are no official wrappers for React, Vue, Svelte or Angular. The `<holo-chart>`
[web component](/guides/frameworks#web-component) works in any framework that renders HTML. To
use the chart API directly instead, create the chart when the component mounts, pass new figures to `react()`, which redraws only what changed, and destroy the
chart when the component unmounts. Destroying (`purge(el)` or `chart.destroy()`) releases the
WebGL context and GPU memory, so always do it.

React:

```tsx
import { useEffect, useRef } from 'react';
import { newPlot, purge, react, type Figure } from '@mk7s/holochart';

export function Chart({ figure }: { figure: Figure }) {
  const ref = useRef<HTMLDivElement>(null);

  // Create the chart once, and destroy it on unmount.
  useEffect(() => {
    const el = ref.current!;
    void newPlot(el, figure);
    return () => purge(el);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Later figures update the chart in place (on mount this is a no-op).
  useEffect(() => {
    void react(ref.current!, figure);
  }, [figure]);

  return <div ref={ref} style={{ width: '100%', height: 400 }} />;
}
```

Pass a new figure object to trigger an update: like Plotly's `react`, unchanged data arrays are
compared by reference, so replace an array instead of mutating it.

Vue:

```vue
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { createChart, type Chart, type Figure } from '@mk7s/holochart';

const props = defineProps<{ figure: Figure }>();
const el = ref<HTMLDivElement>();
let chart: Chart | undefined;

onMounted(() => {
  chart = createChart(el.value!, props.figure);
});
watch(
  () => props.figure,
  (figure) => void chart?.react(figure),
);
onBeforeUnmount(() => chart?.destroy());
</script>

<template>
  <div ref="el" style="width: 100%; height: 400px" />
</template>
```

Holochart needs a browser with WebGL2, so in server-rendered apps create the chart only on the
client (the mount hooks above already do that).

## Requirements

- A browser with **WebGL2**. Browsers without WebGL2 are not supported; see
  [Supported browsers](#supported-browsers).
- **ES modules.** The npm packages are ESM-only and target ES2022. Use a bundler such as Vite,
  webpack, or Rollup, or the IIFE build above. Node 22 and newer can also `require()` them.
- **TypeScript** types are included in every package. No `@types` package is needed. Figures are
  typed: `Figure`, `Data` (every trace type, discriminated on `type`) and `Layout` autocomplete
  every attribute with its documentation, and `createChart`, `newPlot` and `react` check the
  figures they get. See [TypeScript](/guides/typescript).

## Supported browsers

Holochart draws with WebGL2 only: there is no SVG, Canvas 2D or WebGL1 fallback. Without WebGL2,
`createChart` throws a `WebGLUnavailableError`, `newPlot` rejects with one, and the container
shows a text fallback (see
[When WebGL2 is unavailable](/getting-started/first-chart#when-webgl2-is-unavailable)).

| Browser                       | Status                                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Chrome and Edge, desktop      | Tested on every change (headless Chromium)                                                                               |
| Firefox, desktop              | Tested by hand on macOS; it logs two harmless WebGL warnings with 3D meshes. The nightly run on Linux has not passed yet |
| Safari, macOS                 | Its engine (WebKit) is tested nightly, with a few failures open; Safari itself is not tested yet                         |
| Safari on iOS, Chrome Android | Expected to work; not tested yet                                                                                         |

No minimum browser versions have been established. Two differences are known: Safari cannot
export WebP (`toImage({ format: 'webp' })` rejects; PNG and JPEG work), and in Safari the range
selector's buttons are not reached with Tab.

## License

Holochart is released under the
[MIT License](https://github.com/holochart/holochart/blob/main/LICENSE). Third-party components
and their licenses are listed in
[THIRD_PARTY_NOTICES.md](https://github.com/holochart/holochart/blob/main/THIRD_PARTY_NOTICES.md).
