---
title: Content Security Policy
description: The CSP directives Holochart needs for its text worker, fonts and DOM controls, a tested policy, how to run under a policy without blob URLs, and what maps add.
status: complete
---

# Content Security Policy

Holochart runs under a strict Content Security Policy (CSP) with a few additions. It never uses
`eval` or inline scripts, so `script-src` needs neither `'unsafe-eval'` nor `'unsafe-inline'`.
What it does need comes from text rendering: chart text is typeset by
[troika-three-text](https://github.com/protectwise/troika/tree/main/packages/troika-three-text),
which starts a web worker from a `blob:` URL and loads font files itself.

::: tip No chart text under your policy?
If your policy's `script-src` (or `worker-src`) does not allow `blob:`, the text worker cannot
load and charts draw without any text. Turn the worker off before the first chart is created, and
text is typeset on the main thread:

```ts
import { configureText } from '@mk7s/holochart';

configureText({ useWorker: false });
```

Adding `'unsafe-eval'` does not help: the worker loads its code with `importScripts` from `blob:`
URLs, which only `blob:` in `script-src` allows. See [Without blob URLs](#without-blob-urls) to
drop the remaining `blob:` sources as well.
:::

## A working policy

For the npm packages built with a bundler, with every default left as it is:

```text
Content-Security-Policy:
  default-src 'self';
  script-src 'self' blob:;
  worker-src blob:;
  connect-src 'self' blob:;
  font-src 'self' blob:;
  style-src 'self' 'unsafe-inline'
```

Add `img-src 'self' data:` if your figures use `data:` images,
`https://cdn.jsdelivr.net` to `connect-src` if your charts show text outside the Latin script
(see [below](#text-in-other-scripts)), and `'self'` to `worker-src` if a graph trace sets
`worker` (see [Graph layouts in a worker](#graph-layouts-in-a-worker)).

::: info Tested
The policy above and the [stricter one](#without-blob-urls) below were tested on a page served
with the policy as a `Content-Security-Policy` header, in Chromium and Firefox. The page drew a
chart with a title, axes, a legend, text labels, an annotation, the modebar and a hover label
with rich text, exported it as an image, and reported no violation. Each row of the table below
was tested in Chromium by leaving that directive out; the `img-src` row with `layout.images`,
and a 3D scene under the policy above.

Not tested: Safari, with either policy; and update menus, sliders and the range selector, which
add their styles the same way the modebar does.
:::

## What each directive is for

| Directive                   | Why Holochart needs it                                                                                                                                                                               | If it is missing                                                                        |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `script-src blob:`          | The text engine typesets in a web worker. The worker is created from a `blob:` URL and loads its code with `importScripts` from `blob:` URLs.                                                        | Text may be missing. Drawing settles after a bounded wait and logs a warning.           |
| `worker-src blob:`          | The same worker. Browsers fall back to `script-src` when a policy has no `worker-src`, so this matters when your policy sets `worker-src` itself.                                                    | The same.                                                                               |
| `connect-src blob:`         | The built-in font is turned into a `blob:` URL, and the text engine fetches fonts with `XMLHttpRequest`.                                                                                             | The same.                                                                               |
| `font-src blob:`            | The same font is registered as a CSS font face, which Holochart measures text with.                                                                                                                  | Text is drawn, but measured with a system font, so labels can be placed a bit off.      |
| `style-src 'unsafe-inline'` | The modebar, update menus, sliders, range selector and the legend's keyboard buttons each add a `<style>` element to the page; rich text in hover labels (`<span style="…">`) uses style attributes. | Charts draw, but these controls lose their styling: the modebar shows as plain buttons. |
| `img-src data:`             | For inline images in `layout.images`, `marker.image`, the `image` trace's `source` and 3D textures.                                                                                                  | The affected images are missing.                                                        |

When text is blocked, lines, markers, bars, grid lines and legend symbols can still appear.
`newPlot` and `react` wait for typesetting, but resolve if the text engine doesn't respond.
Holochart warns once, and the browser may also log the blocked request. Requests blocked inside
the worker (a missing `script-src blob:` or `connect-src blob:`) can appear as `importScripts`
or "Failure loading font" errors instead of CSP reports on the page.

`data:` is not needed for fonts, in `font-src` or in `connect-src`. The built-in font ships as
base64 inside the JavaScript bundle and is converted to a `blob:` URL in the page; nothing is
loaded from a `data:` URL.

## Without blob URLs

If your policy cannot allow `blob:`, turn the worker off and serve the built-in font's files
yourself. Text is then typeset on the main thread.

Copy the four `.otf` files and `GUST-FONT-LICENSE.txt` from
`node_modules/@mk7s/holochart/dist/fonts/` to your site, then configure text before the first
chart is created:

```ts
import { configureText } from '@mk7s/holochart';

configureText({
  useWorker: false,
  defaultFontFaces: {
    regular: '/fonts/texgyreheros-regular.otf',
    bold: '/fonts/texgyreheros-bold.otf',
    italic: '/fonts/texgyreheros-italic.otf',
    boldItalic: '/fonts/texgyreheros-bolditalic.otf',
  },
});
```

With that, this policy is enough:

```text
Content-Security-Policy:
  default-src 'self';
  style-src 'self' 'unsafe-inline'
```

`configureText` applies to every chart on the page. Call it once, before any chart draws text:
the text engine reads its configuration when it typesets the first label and ignores later
changes.

`useWorker: false` alone removes the need for `blob:` in `script-src` and `worker-src`, but not
in `connect-src` and `font-src`; `defaultFontFaces` removes those.

## The script-tag build

`holochart.iife.min.js` loads the built-in font from the `fonts/` folder next to the script
instead of from the bundle, so it needs no `blob:` in `connect-src` or `font-src`. The policies
below were tested with the script and its `fonts/` folder served from the page's own origin.
Loaded from a CDN, the CDN's origin has to be in `script-src`, `connect-src` and `font-src`
(not tested).

The worker is the same. Either allow it:

```text
Content-Security-Policy:
  default-src 'self';
  script-src 'self' blob:;
  worker-src blob:;
  style-src 'self' 'unsafe-inline'
```

or turn it off with `Holochart.configureText({ useWorker: false })` before the first
chart, and `default-src 'self'; style-src 'self' 'unsafe-inline'` is enough.

## Your own fonts

The text engine requests fonts registered with [`fonts.register`](/fundamentals/styling-themes#web-fonts)
with `XMLHttpRequest`. The browser also requests them as CSS font faces. In local tests, Chromium
and Firefox reused an immutable same-origin response across those two consumers. WebKit
transferred the file twice. Fonts served from your own origin are covered by `'self'`. A font
on another origin needs that origin in both `connect-src` and `font-src`.

## Text in other scripts

The built-in font covers Latin text. For characters it lacks, such as Cyrillic or CJK, the text
engine downloads a fallback font for that script from `https://cdn.jsdelivr.net`. Under a policy
that blocks it, a label with such characters is not drawn and the chart's promise stays pending,
as above.

Either add `https://cdn.jsdelivr.net` to `connect-src`, or avoid the download: register a font
that has the script and use it in the figure, as described in
[Locales](/fundamentals/locales). `configureText({ unicodeFontsURL })` points the
text engine at a self-hosted copy of the fallback fonts instead; that route has not been tested.

## Maps

[Bundled geographic maps](/fundamentals/maps) need **nothing more by default**. The base map (Natural Earth
coastlines, countries, lakes and rivers), the table of country names and the extra projections
are chunks of the geo package, which your bundler emits next to your own chunks: they are loaded
with `import()` from your origin, so `script-src 'self'` covers them, and no request leaves the
page. A map works offline and under `connect-src 'self'`. There is no worker and no tile server.

Two attributes make a map fetch from a URL you give. Both use `fetch`, so the origin has to be
in `connect-src` if it differs from the page's origin.

| Attribute                      | What is fetched                                                                                   | Directive                   |
| ------------------------------ | ------------------------------------------------------------------------------------------------- | --------------------------- |
| `config.topojsonURL`           | The base map files, instead of the bundled ones: `<url>/world_110m.json`, `<url>/usa_50m.json`, … | `connect-src <that origin>` |
| `geojson` of a trace, as a URL | The regions of a `choropleth`, or the features a `scattergeo` trace's `locations` name            | `connect-src <that origin>` |

```text
Content-Security-Policy:
  default-src 'self';
  script-src 'self' blob:;
  worker-src blob:;
  connect-src 'self' blob: https://maps.example.com;
  font-src 'self' blob:;
  style-src 'self' 'unsafe-inline'
```

When the policy blocks one of them, the request fails like any failed load: the chart is drawn
without the base layers (or without the trace that needed the file), the console has one warning
next to the browser's CSP report, and `chart.ready` still resolves. Passing the `geojson` as an
object, fetched by your own code, or leaving `topojsonURL` unset avoids both.

`config.topojsonURL` is empty by default, where Plotly's default is its CDN.

These rows follow from how the package loads its data and have not been tested under a served
policy the way the rows above were.

### Tile maps

The optional `map` subplot uses MapLibre and defaults to a blank `white-bg` map. Use inline
GeoJSON for layers to keep map data local. For an online basemap or custom layers, allow the
origins that serve the style and its data in `connect-src`, including the tile, sprite and glyph
origins referenced by that style. Add image hosts to `img-src` where needed.
[Connection sources](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src) ·
[Image sources](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/img-src)

Allow the MapLibre worker in `worker-src` with `'self'` for a worker you serve from the page's
origin, or `blob:` for a build that creates the worker from a blob.
[MapLibre CSP directives](https://maplibre.org/maplibre-gl-js/docs/#csp-directives)

The script-tag build imports MapLibre from the `maplibre` folder next to the script and adds its
stylesheet as a `<link>`. Served from your own origin, `'self'` in `script-src`, `style-src` and
`worker-src` covers them.

Untrusted figures use the blank style and skip raster and URL-backed layout layers.
[Tile maps](./tile-maps)

## Graph layouts in a worker

A [graph](/charts/graphs/graph#performance-notes) with worker layout enabled uses
`layout-worker.js` from `@mk7s/holochart-traces-graph`. Large graphs with `config.worker`
enabled also use `link-index-worker.js` to prepare the link-hover grid. Vite and webpack
emit the files next to your own chunks. Both load from your origin, so allow `'self'`
in `worker-src`.

```text
worker-src 'self' blob:;
```

A policy without `worker-src` needs nothing more when `script-src` or `default-src` has
`'self'`: browsers fall back to it. The [policy above](#a-working-policy) sets
`worker-src blob:` alone. Add `'self'` to allow the graph workers.

The script-tag build has the same two files in the `graph` folder next to
`holochart.iife.min.js`, and `'self'` covers them when you serve the scripts from your own origin.
Loaded from a CDN they cannot start, because browsers only start a worker from the page's own
origin. Large layouts then run on the main thread, with one warning in the console.

If a worker cannot start, the console explains why and the work falls back to short
slices on the main thread. This can happen when the policy blocks a file, the bundler
doesn't emit it, or the page is opened from `file://`.

To host the workers yourself, copy `layout-worker.js` and `link-index-worker.js` from
`node_modules/@mk7s/holochart-traces-graph/dist/` to the same directory on your site.
Set the layout worker URL before drawing the first graph.

```ts
import { setGraphWorkerUrl } from '@mk7s/holochart/graph';

setGraphWorkerUrl('/assets/layout-worker.js');
```

The address has to be on the page's own origin; browsers do not start a worker from another.
Both worker files are self-contained and use neither `eval` nor `importScripts`.

::: info Tested
In Chromium with Vite, `default-src 'self'` in a `<meta>` element allows the layout worker.
With `worker-src blob:`, the layout runs on the main thread. Adding `'self'` enables the
worker again. A separate Chromium test loads both hosted workers under a strict same-origin
response header. Webpack and Parcel document support for the worker URL pattern.
:::

## Other things a policy can block

- **Images.** `layout.images` and `marker.image` load from the URLs you give them, so `img-src`
  has to allow those origins. For a figure you did not write (a model's, a user's), set
  `config.untrusted` and list the origins in `config.allowedOrigins` as well: Holochart then
  drops the other URLs before the browser sees them, and the policy is a second line. See
  [Figures from a model](#figures-from-a-model).
- **3D textures.** URLs in `scene.lighting.environment`, `material.matcap` and
  `line.material.matcap` also need their origin in `img-src`. The `studio` and `city`
  lighting presets run locally.
- **Image export.** `toImage` returns a `data:` URL. Showing the result in an `<img>` needs
  `data:` in `img-src`. An export may fetch figure images to inline them or load tiles when
  redrawing a map.
- **Lazy chunks.** Holochart loads parts of itself on demand (the text engine, image export,
  animation, the data of maps) with `import()`. Bundlers emit them as files next to your own chunks, so
  `script-src 'self'` covers them.

## Figures from a model

A Content Security Policy limits what the page can load; it does not know which figure asked.
When a figure comes from a language model or another source you do not control, turn on
`config.untrusted` last, so the figure's own config cannot turn it off:

```ts
import { createChart } from '@mk7s/holochart';

createChart(el, {
  ...figure,
  config: { ...figure.config, untrusted: true, allowedOrigins: ['https://cdn.example.com'] },
});
```

Holochart then loads figure images, 3D textures, custom `geojson` and `config.topojsonURL`
only from `data:` URLs and the origins listed (`'self'` for the page's own). It removes
`<a href>` links from text, drops custom modebar buttons, and rejects a figure past its size limits
with a `ValidationError`
(code [`limit-exceeded`](../reference/errors#limit-exceeded)). What it removed is reported as
warnings of code [`blocked-content`](../reference/errors#blocked-content). The full list of
places a figure reaches the page is in the repository's `SECURITY.md`.

See also [Troubleshooting](./troubleshooting#fonts-and-text).
