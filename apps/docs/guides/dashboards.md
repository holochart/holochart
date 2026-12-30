---
title: Dashboards
description: Build pages with many charts without running out of WebGL contexts, using the shared renderer.
status: complete
milestone: M7
---

# Dashboards

Use one figure when panels should behave like one chart. Use separate figures when each card
needs its own layout and lifecycle. Either layout can work in a dashboard, and separate cards
don't have to use a separate WebGL context each.

## One figure or separate cards?

| Use subplots in one figure when                                                                                                           | Use separate figures when                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Panels compare data on a common scale. Link compatible axes within the figure with `matches` so panning or zooming one updates the other. | Cards have independent ranges, controls, or update schedules. Link their state explicitly in the host app if needed. |
| You want one title, figure-level legend, and an image export of the whole arrangement.                                                    | Cards should wrap, reorder, resize or unmount independently. Export each card separately.                            |

For example, stack revenue and order volume on matching date axes when readers need to compare
the same dates at a glance. Put a sales chart and an independently refreshed map in separate
cards. A [subplot grid](/fundamentals/layout-axes-subplots) defines
positions inside a figure. Resizing that figure does not reflow its subplots into a new grid.

The shared renderer changes the cost of many separate figures, but it does not make them
share axes or put them in one export. Choose based on how the panels should behave first.

## Responsive dashboard cards

Let CSS size the host elements. Give each chart a height, allow its grid item to shrink, and set
`config.responsive: true`. Leave `layout.width` and `layout.height` unset so the chart takes
both dimensions from its host. A fixed layout dimension still wins for that dimension.

```html
<div class="dashboard-grid">
  <div class="dashboard-chart" id="revenue"></div>
  <div class="dashboard-chart" id="orders"></div>
</div>
```

```css
.dashboard-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
  gap: 1rem;
}

.dashboard-chart {
  min-width: 0;
  height: clamp(16rem, 40vw, 24rem);
}
```

```ts
import { newPlot, purge } from '@mk7s/holochart';

const cards = [
  { el: document.getElementById('revenue')!, title: 'Revenue', values: [12, 19, 16] },
  { el: document.getElementById('orders')!, title: 'Orders', values: [8, 11, 9] },
];

await Promise.all(
  cards.map(({ el, title, values }) =>
    newPlot(el, [{ type: 'bar', y: values }], { title: { text: title } }, { responsive: true }),
  ),
);

// Call from your framework's unmount hook.
export function destroyDashboard() {
  for (const { el } of cards) purge(el);
}
```

The cards collapse to one column when the container gets narrow, and their charts follow the
new widths without a window resize handler. If a card is in a hidden tab, mount it when the tab
can supply a size, or leave responsive mode enabled so it can resize when revealed.

## Many cards: `createDashboard`

<Since version="0.1.0-alpha.3" />

`createDashboard` makes that grid for you, and starts each chart when its card comes near the
visible part of the page. A page of 200 cards then builds only the first screens of charts when it
opens, and the others as readers scroll to them.

```ts
import { createChart } from '@mk7s/holochart';
import { createDashboard } from '@mk7s/holochart/dashboard';

const dashboard = createDashboard(
  document.getElementById('app')!,
  [
    { label: 'Revenue', wide: true, figure: { data: [{ type: 'bar', y: [12, 19, 16] }] } },
    { label: 'Orders', figure: () => fetch('/figures/orders.json').then((r) => r.json()) },
  ],
  { createChart, minWidth: 320, height: 280, gap: 16 },
);
await dashboard.ready; // The charts near the top are drawn.
```

- **A figure can be a function**, also an async one. It runs when the card is about to be seen, so its
  data isn't loaded before.
- **`wide: true`** gives a card the whole row, and `height` a height of its own.
- **`label`** names the card for screen readers, also before its chart is there.
- **`createChart`** decides which chart types the cards can use: pass the one from the
  [entry you import](/getting-started/choosing-an-import).
- **`mount(index)` and `mountAll()`** start charts that are still out of view, for example before you
  print, export or [link](#link-separate-charts) them. `lazy: false` starts all of them at once.
- **`onError`** receives the error of a card whose figure failed to load; `mount(index)` tries again.
- **`destroy()`** destroys every chart and removes the grid.

<Example id="layout/dashboard-cards" :height="560" />

## WebGL contexts

Every WebGL canvas needs a **context**, and browsers keep only so many alive per page: about 16
on desktop and 8 on mobile Chrome. When a page asks for one more, the browser drops the oldest,
and that canvas goes blank. Chrome logs "Too many active WebGL contexts. Oldest context will be
lost."

Holochart keeps a page within a fixed budget instead:

- The first **4** charts on a page each get a context of their own.
- Every chart after that draws through one **shared renderer**: a single context that renders
  each chart in turn and copies the frame into that chart's canvas.
- [Image export](./export) always uses the shared renderer.
- Text uses one more context per page to generate glyphs.

So a page uses at most 6 contexts for 5 charts or 500. Nothing to configure: a chart on the
shared renderer draws the same pixels, hovers, zooms and exports like any other.

```ts
import { newPlot, type Figure } from '@mk7s/holochart';

declare const panels: [HTMLElement, Figure][];

// 40 charts, 6 WebGL contexts.
for (const [el, figure] of panels) await newPlot(el, figure);
```

### Choosing per chart

`config.sharedRenderer` overrides the default for one chart:

| Value              | Behavior                                                                               |
| ------------------ | -------------------------------------------------------------------------------------- |
| `'auto'` (default) | A context of its own while fewer than 4 charts have one, the shared renderer otherwise |
| `true`             | Always the shared renderer                                                             |
| `false`            | Always a context of its own                                                            |

Use `true` when the page has other WebGL content (a map, another library) and you want
Holochart to take as few contexts as possible: with it on every chart, the page uses two.

Use `false` for a chart that animates continuously at a large size, such as a full-screen 3D
scene, if it would otherwise land on the shared renderer: a chart with its own context skips
the copy into its canvas each frame. Keep the number of such charts well under the browser's
limit; beyond it the oldest chart loses its context and emits `webglcontextlost`.

Changing `config` re-creates the chart's renderer, so set `sharedRenderer` when the chart is
created.

### What sharing changes

- Shared charts must agree on `config.antialias` and `config.powerPreference` to use the same
  context. Each distinct combination gets a shared renderer of its own.
- `chart.three.renderer` is the shared `WebGLRenderer`. Its `domElement` is not the chart's
  canvas; use `chart.element.querySelector('canvas')` (a chart owns exactly one). Renderer-wide
  settings you change through it apply to every chart on that renderer.
- If the shared context is lost (a GPU reset), every chart on it emits `webglcontextlost`, and
  each redraws when it is restored.

## Charts out of view

<Since version="0.1.0-alpha.1" />

A chart that is scrolled out of view draws nothing. This is `config.offscreen`, on by default:

| Value                 | Behavior                                                                                                    |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| `'release'` (default) | No frames while out of view. After 10 s out of view, the GPU memory of its geometry is freed.               |
| `'pause'`             | No frames while out of view. GPU memory is kept, so a chart that scrolls back in redraws without uploading. |
| `'draw'`              | Draws as if on screen.                                                                                      |

"Out of view" has a margin of a quarter of the viewport, so a chart starts drawing just before
it scrolls in. Updates made while a chart is out of view (`extendTraces`, `react`, a
[stream](./performance#stream-writer)) are not lost: the chart draws them once, when it is back
in view. Its canvas keeps the last frame meanwhile, so nothing goes blank.

Freed geometry is uploaded again from the chart's own copy of the data the next time it draws:
a few milliseconds for a chart of thousands of points. Choose `'pause'` for charts with millions
of points that users scroll past and back often, and `'draw'` when something reads the canvas
pixels of a chart out of view. [Image export](./export) is not affected: it always draws.

<Example id="demos/dashboard-200" />

The example above runs 200 live charts on one page: four with contexts of their own, 196 on the
shared renderer, and only the few in view drawing. Its status line counts the charts that drew
in the last five seconds.

### Always call `purge`

A chart holds its context, or its place on the shared renderer, until it is destroyed. Call
`purge(el)` (or `chart.destroy()`) when a chart leaves the page, for example in a framework's
unmount hook. A chart that is removed from the DOM without it keeps its context alive.

## Link separate charts

<Since version="0.1.0-alpha.1" />

Use `linkCharts` from `@mk7s/holochart/link` after the charts are ready (with `createDashboard`, on the
charts that `mountAll()` returns). It shares pointer hover
along x, settled x-axis ranges and selection by `ids` by default. Use `hover: 'y'` for a vertical
comparison, `axes: ['xaxis', 'yaxis']` for linked ranges on both axes, or
`selection: 'customdata'` for scalar row keys carried in `customdata`. Match equivalent data
units across linked axes. Each chart can order its rows independently.

```ts
import type { Chart } from '@mk7s/holochart';
import { linkCharts } from '@mk7s/holochart/link';

declare const charts: readonly Chart[];
const unlink = linkCharts(charts, { axes: ['xaxis'], selection: 'ids' });
// Call unlink() when the dashboard is unmounted, then destroy its charts.
```

To recalculate summaries from a brush, read `selectionpreview` for the drag geometry and
`selected` for the exact rows on release. The example filters three monthly summaries from
100,000 orders. The four charts use one shared renderer. Double-click outside the selection in
the scatter plot to clear the filter.

<Example id="selections/crossfilter" />

Real-time dashboards are covered by [`streamTrace`](./performance#stream-writer) and the example
in the performance guide.
