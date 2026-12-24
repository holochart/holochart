---
title: Server-side rendering
description: Use Holochart in Next.js, Nuxt and other server-rendered apps — what is safe on the server, and how to load the chart on the client only.
status: complete
---

# Server-side rendering

A chart is drawn with WebGL in the browser, so the server renders an empty element of the right
size and the browser fills it in. This guide covers what you can do on the server, and how to
keep Holochart out of the server render and the first JavaScript bundle in Next.js and Nuxt.

## What works on the server

**Importing Holochart is safe.** `import '@mk7s/holochart'` touches neither `window` nor
`document`: the module loads in Node without a DOM, so a component that imports it can be
rendered on the server. This was checked by importing the ESM build in Node 26.

**Building figures works.** A figure is plain data. You can assemble it on the server, including
with [Express](/express/), and send it to the browser as JSON:

```ts
import { express } from '@mk7s/holochart';

// On the server: rows from a database, a figure out.
const figure = express.bar(
  [
    { month: 'Jan', revenue: 12 },
    { month: 'Feb', revenue: 18 },
  ],
  { x: 'month', y: 'revenue' },
);
const body = JSON.stringify(figure);
```

**Drawing does not.** `newPlot`, `createChart` and `toImage` need a DOM element and a WebGL2
context, and throw without them. Call them from code that only runs in the browser: a mount
hook, or an event handler. For files generated on the server, use the separate Node export package.

## Export files from Node.js

<Since version="0.1.0-alpha.1" />

`@mk7s/holochart-export` runs the browser exporters in headless Chromium. It returns file bytes
without requiring a display or adding Chromium to your web app. Install it in a Node 22 or later
project, then install the Chromium version used by Playwright.

```sh
npm install @mk7s/holochart-export
npx playwright@1.65.1 install chromium
```

Use `npx playwright@1.65.1 install --with-deps chromium` if your Linux system also needs Chromium's
system libraries. [Playwright browser installation](https://playwright.dev/docs/browsers)

<!-- docs-gates: no-typecheck -->

```ts
import { writeFile } from 'node:fs/promises';
import { render } from '@mk7s/holochart-export';

const bytes = await render(
  { data: [{ y: [2, 5, 3] }] },
  { format: 'svg', width: 640, height: 360 },
);
await writeFile('figure.svg', bytes);
```

For repeated exports, call `createRenderer()` once and `await renderer.close()` when finished.
Each render gets a new browser context. Figures can use built-in 2D and 3D traces, the optional
`graph`, `graph3d`, `chord`, `decisiontree`, `ridgeline`, `horizon` and `beeswarm` traces,
and embedded images (`data:` URLs). `scattermap`, `choroplethmap` and `densitymap` can use the
default `layout.map.style: 'white-bg'` basemap. The Node package provides MapLibre, its worker and
its stylesheet for these figures. The renderer blocks remote assets, including map tiles and
styles, and local asset paths.
For a terminal workflow, the same package installs the `holochart` command.

```sh
npm exec -- holochart export figure.json -o figure.png
npm exec -- holochart validate figure.json
npm exec -- holochart describe figure.json --format json
npm exec -- holochart schema -o plot-schema.json
```

The CLI accepts PNG, JPEG, WebP, SVG and PDF. `validate` and `schema` run in Node. `describe`
can also run in Node for figures made of pie, funnel-area, indicator, table, treemap, sunburst,
icicle, Sankey, parallel coordinates, parallel categories, chord diagrams, decision trees and
tile-map traces when their data and any GeoJSON are inline. Descriptions that depend on
computed axes or a rendered view use Chromium.

## Reserve the space

Give the chart's element its size in CSS, so that the server-rendered page already has the
chart's box and nothing moves when the chart appears:

```html
<div style="width: 100%; height: 400px"></div>
```

An element without a height gets a chart of the default height, 450 px, and the page shifts by
that much when it draws. Set `config.responsive: true` if the chart should follow later changes
to its container size.

## Next.js

The [React recipe](./frameworks#react) works as it is in a Client Component: effects don't run
on the server, and the import is safe there.

```tsx
'use client';

import { useEffect, useRef } from 'react';
import { newPlot, purge, react, type Figure } from '@mk7s/holochart';

export function Chart({ figure }: { figure: Figure }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current!;
    newPlot(el, figure).catch(console.error);
    return () => purge(el);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    react(ref.current!, figure).catch(console.error);
  }, [figure]);

  return <div ref={ref} style={{ width: '100%', height: 400 }} />;
}
```

A Server Component can build the figure and pass it down as a prop. Functions cannot cross from
a Server Component to a Client Component, so add [style functions](/fundamentals/conditional-styling)
and `config.renderHover` in the client.

That component puts Holochart and three.js in the page's JavaScript. To load them only when a
chart is shown, import the component with `next/dynamic` and `ssr: false`, from another Client
Component. [Next.js lazy loading](https://nextjs.org/docs/app/guides/lazy-loading)

```tsx
'use client';

import dynamic from 'next/dynamic';

export const LazyChart = dynamic(() => import('./Chart').then((m) => m.Chart), {
  ssr: false,
  // The same box as the chart, so the page doesn't move when it loads.
  loading: () => <div style={{ width: '100%', height: 400 }} />,
});
```

## Nuxt

The [Vue recipe](./frameworks#vue) draws in `onMounted`, which runs in the browser. Wrap
`Chart.vue` in `<ClientOnly>` to render a placeholder on the server and mount the chart on the
client. The fallback reserves the same size as the chart. [Nuxt ClientOnly](https://nuxt.com/docs/4.x/api/components/client-only)

```vue
<template>
  <ClientOnly>
    <Chart :figure="figure" />
    <template #fallback>
      <div style="width: 100%; height: 400px" />
    </template>
  </ClientOnly>
</template>
```

You can also put a wrapper in `components/ChartWrapper.client.vue` and use `<ChartWrapper>`
via Nuxt's component auto-import or `#components`. Put the mount hook in its `Chart.vue` child
so the element ref exists when the hook runs during hydration. Reserve the chart's height around
the wrapper on the page. [Nuxt client components](https://nuxt.com/docs/4.x/directory-structure/app/components#client-components)

```vue
<script setup lang="ts">
import type { Figure } from '@mk7s/holochart';
import Chart from './Chart.vue';

defineProps<{ figure: Figure }>();
</script>

<template>
  <Chart :figure="figure" />
</template>
```

Fetch the figure with `useFetch` or `useAsyncData`. With `useAsyncData`, pass `{ deep: false }`
to keep Vue from making the figure's data arrays deeply reactive. For figures you assemble
locally, use a `shallowRef` or `markRaw`. [Nuxt useAsyncData](https://nuxt.com/docs/4.x/api/composables/use-async-data)

## Other frameworks

The rule is the same everywhere: import freely, draw on mount.

- **SvelteKit**: `onMount` doesn't run on the server, so the
  [Svelte recipe](./frameworks#svelte) works as it is.
- **Angular**: `ngAfterViewInit` also runs during server rendering. Guard the `newPlot` call
  with `isPlatformBrowser`, or create the chart in `afterNextRender`.

## Without WebGL2

A browser without WebGL2 gets a short note and the chart's text description in the element
instead of a chart, and `newPlot` rejects with a `WebGLUnavailableError`. See
[Troubleshooting](./troubleshooting#no-webgl2).

::: info How this page was checked
Node 26 ran the import, figure building and server error examples. Chromium checked production
builds with Next.js 16.4.6 and with Nuxt 4.7.1 and Vue 3.5.46. The server HTML reserved chart
space, and the browser mounted, updated, resized, unmounted and remounted each chart.
:::
