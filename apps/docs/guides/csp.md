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
| `img-src data:`             | Only for `data:` URIs in `layout.images`, `marker.image` and the `image` trace's `source`.                                                                                                           | Those images are not drawn; a warning is logged.                                        |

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
import { render } from '@mk7s/holochart';

render.configureText({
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

`holochart.iife.min.js` loads the built-in font from the `fonts/` folder next to the script.
When the policy allows it, the script makes one HTTP request and shares its bytes with CSS
and the text engine through an in-memory `blob:` URL.
When the policy blocks that URL, the affected loader falls back to the hosted font URL, so
the policies below still work. A stricter policy may report the blocked probe in the browser
console. To use the hosted URLs directly without probing, configure `defaultFontFaces`
with your own font URLs before drawing the first chart.
The policies below assume the script and its `fonts/` folder are served from the page's own origin.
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

or turn it off with `Holochart.render.configureText({ useWorker: false })` before the first
chart, and `default-src 'self'; style-src 'self' 'unsafe-inline'` is enough.

## Your own fonts

A font registered with [`fonts.register`](/fundamentals/styling-themes#web-fonts) is requested twice: by
the text engine with `XMLHttpRequest`, and by the browser as a CSS font face. Fonts served from
your own origin are covered by `'self'`. A font on another origin needs that origin in both
`connect-src` and `font-src` (not tested).

## Text in other scripts

The built-in font covers Latin text. For characters it lacks, such as Cyrillic or CJK, the text
engine downloads a fallback font for that script from `https://cdn.jsdelivr.net`. Under a policy
that blocks it, a label with such characters is not drawn and the chart's promise stays pending,
as above.

Either add `https://cdn.jsdelivr.net` to `connect-src`, or avoid the download: register a font
that has the script and use it in the figure, as described in
[Locales](/fundamentals/locales). `render.configureText({ unicodeFontsURL })` points the
text engine at a self-hosted copy of the fallback fonts instead; that route has not been tested.

## Maps

[Maps](/fundamentals/maps) need **nothing more by default**. The base map (Natural Earth
coastlines, countries, lakes and rivers), the table of country names and the extra projections
are chunks of the geo package, which your bundler emits next to your own chunks: they are loaded
with `import()` from your origin, so `script-src 'self'` covers them, and no request leaves the
page. A map works offline and under `connect-src 'self'`. There is no worker and no tile server.

Two attributes make a map fetch from a URL you give. Both use `fetch`, so the origin has to be
in `connect-src` unless it is your own:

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

## Graph layouts in a worker

A [graph](/charts/graphs/graph#performance-notes) with `worker` set lays itself out in a web
worker. Unlike the text worker, this one is a file, not a `blob:` URL: `layout-worker.js` of
`@mk7s/holochart-traces-graph`, which Vite and webpack emit next to your own chunks. It loads
from your own origin, so `worker-src` has to allow `'self'`:

```text
worker-src 'self' blob:;
```

A policy without `worker-src` needs nothing more when `script-src` or `default-src` has
`'self'`: browsers fall back to it. The [policy above](#a-working-policy) sets
`worker-src blob:` alone, which blocks this worker: add `'self'`.

If the worker cannot start (the policy blocks it, the bundler did not emit the file, as esbuild
does not, or the page is opened from `file://`), nothing breaks: the layout runs on the main
thread a few milliseconds at a time, with the same result, and the console has one warning that
says why.

To serve the file yourself, copy
`node_modules/@mk7s/holochart-traces-graph/dist/layout-worker.js` (one file, no imports, about
30 kB gzipped) to your site and name it before the first graph is drawn:

```ts
import { setGraphWorkerUrl } from '@mk7s/holochart/graph';

setGraphWorkerUrl('/assets/layout-worker.js');
```

The address has to be on the page's own origin; browsers do not start a worker from another.
The worker fetches nothing and uses neither `eval` nor `importScripts`.

::: info Tested
In Chromium, with the policy in a `<meta>` element: `default-src 'self'` runs the worker; the
policy above with `worker-src blob:` falls back to the main thread; with
`worker-src 'self' blob:` the worker runs. Firefox, Safari and a policy sent as a header were
not tested. Vite was tested; webpack and Parcel document support for the pattern and were not.
:::

## Other things a policy can block

- **Images.** `layout.images` and `marker.image` load from the URLs you give them, so `img-src`
  has to allow those origins. For a figure you did not write (a model's, a user's), set
  `config.untrusted` and list the origins in `config.allowedOrigins` as well: Holochart then
  drops the other URLs before the browser sees them, and the policy is a second line. See
  [Figures from a model](#figures-from-a-model).
- **Image export.** `toImage` returns a `data:` URL and loads nothing. If you show the result in
  an `<img>`, your `img-src` has to allow `data:`.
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

Holochart then loads `layout.images`, `marker.image` and `config.topojsonURL` only from `data:`
URLs and the origins listed (`'self'` for the page's own), removes `<a href>` links from text,
drops custom modebar buttons, and rejects a figure past its size limits with a `ValidationError`
(code [`limit-exceeded`](../reference/errors#limit-exceeded)). What it removed is reported as
warnings of code [`blocked-content`](../reference/errors#blocked-content). The full list of
places a figure reaches the page is in the repository's `SECURITY.md`.

See also [Troubleshooting](./troubleshooting#fonts-and-text).
