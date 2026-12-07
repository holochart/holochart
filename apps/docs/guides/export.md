---
title: Exporting images
description: Export charts as PNG, JPEG, WebP, editable SVG or single-page PDF, from code or the modebar, and save the figure as JSON.
status: complete
---

# Exporting images

`chart.toImage()` renders a chart and resolves to a data URL, ready for a download or an upload.
Image formats can also go in an `<img>`. It works like Plotly's `toImage`, with the same options.

```ts
const url = await chart.toImage({ format: 'png', width: 1200, height: 600, scale: 2 });
document.querySelector('img')!.src = url; // 'data:image/png;base64,…'
```

<Example id="export/to-image" :height="520" />

## Options

| Option          | Default            | What it does                                                                                                           |
| --------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `format`        | `'png'`            | `'png'`, `'jpeg'`, `'webp'`, `'svg'` or `'pdf'`.                                                                       |
| `width`         | the chart's width  | Width in CSS px. The figure is laid out again at this size, not scaled: margins, ticks and legend adapt.               |
| `height`        | the chart's height | Height in CSS px, likewise.                                                                                            |
| `scale`         | `1`                | Pixels per CSS px: `scale: 2` gives a `2·width × 2·height` image with sharp text and lines. Independent of the screen. |
| `transparent`   | `false`            | Drop the background, for an image with an alpha channel (see below). Ignored for JPEG, which has no alpha.             |
| `imageDataOnly` | `false`            | Resolve to the base64 data only, without the data URL prefix (Plotly).                                                 |

Out-of-range values reject the promise with a `RangeError`, as does an image larger than the GPU
can draw (browsers usually allow up to 8192 or 16384 px per side; lower `scale` then).

## What's in the image

The image is not a screenshot of the canvas. The figure is drawn again **offscreen** by a
temporary chart laid out at the requested size, rendered once at `scale`, read back when every
label, font and layout image is in, and thrown away. The temporary chart draws through the
[shared renderer](./dashboards#webgl-contexts), so exporting does not use up a WebGL context
however many exports run at once. So:

- everything drawn in WebGL is included: traces, axes, text, the legend, annotations, shapes,
  layout images and colorbars, and the current selection (unselected points dimmed);
- the modebar, hover labels and the selection outline are not: they are page elements over the
  canvas;
- the chart on the page is not touched: no flicker, and hover, zoom and updates carry on during
  the export;
- the result is the same on every screen, whatever its pixel ratio.

The vector writers load on demand. If you self-host the classic script, serve
`holochart-svg-export.js` and `holochart-pdf-export.js` beside `holochart.iife.min.js`.

### Editable SVG

```ts
await chart.downloadImage({ format: 'svg', filename: 'revenue' });
```

SVG keeps common 2D marks as paths, rectangles and circles, and standard chart labels as editable
text. Holochart embeds the font files used by the chart when it can read them and keeps an absolute
font reference otherwise. `scale` sets the SVG's outer dimensions and the resolution of any raster
layers. It does not change the vector layout.

Images, heatmaps, 3D and 2.5D scenes, and DOM-rendered traces stay raster. Some styles, such as
patterns, custom markers, and wrapped text, also fall back to raster. These are embedded as PNG
layers labeled with `data-holochart-raster`, so the rest of the chart stays editable.

### Single-page PDF

```ts
// 816 × 1056 CSS pixels at 96 px/in = 8.5 × 11 in (US Letter).
await chart.downloadImage({
  format: 'pdf',
  filename: 'revenue',
  width: 816,
  height: 1056,
  scale: 2,
});
```

PDF uses the same vector drawing as SVG. Supported marks stay sharp at any zoom, and text is
searchable and selectable. Holochart embeds the default chart fonts and readable custom fonts.
If a custom face can't be read or embedded, PDF uses an available face instead. The layers that
SVG embeds as PNG remain raster in PDF.

Page size is `width × height` in CSS pixels at 96 px per inch. `scale` increases the resolution of
the raster layers without changing the physical page. For example, `scale: 2` gives those layers
192 pixels per inch.

**Commercial printing.** PDF export keeps the chart's RGB colors. It does not convert to CMYK or
produce PDF/X. For colors that hold up in print, start with a less saturated palette and check it
against your printer's CMYK ICC profile. Ask your print provider for the required profile and
PDF/X preset, then convert and proof the PDF with those settings.
[Adobe's print color management guide](https://helpx.adobe.com/acrobat/desktop/print-documents/color-print-quality/color-manage-composite.html)

### Transparent background

The default look paints the paper and the plot area in `#0a0a0f`. With `transparent: true` both
are dropped, so the image sits on whatever background it is placed on. A `plot_bgcolor` your
figure sets itself is kept.

```ts
const url = await chart.toImage({ transparent: true }); // PNG or WebP with alpha
```

Text and grid colors stay as they are: for a light page, export a light theme
(`layout.template: 'plotly-classic'`, see [Themes & templates](/customization/themes-templates)).

## Downloading

`chart.downloadImage()` exports and saves the file through a download link. It takes the same
options plus `filename` (without extension, default `newplot`) and resolves to the file name.

```ts
await chart.downloadImage({ filename: 'revenue', format: 'jpeg', scale: 2 }); // 'revenue.jpeg'
```

### The modebar camera button

The camera button in the modebar calls `downloadImage` with
[`config.toImageButtonOptions`](/reference/config): `format`, `filename`, `width`, `height` and
`scale`. Unset fields use the defaults above.

```ts
createChart(el, {
  data,
  layout,
  config: { toImageButtonOptions: { format: 'png', filename: 'dashboard', scale: 2 } },
});
```

To remove the button, add `'toImage'` to `config.modeBarButtonsToRemove`.

## Plotly-style functions

The functional API takes the chart's element, like Plotly:

```ts
import { toImage, downloadImage } from '@mk7s/holochart';

const url = await toImage(el, { format: 'webp', width: 800, height: 400 });
await downloadImage(el, { filename: 'chart' });
```

`toImage` also accepts a figure object, `{ data, layout, config }`, and draws it offscreen without
a chart on the page, at `layout.width` × `layout.height` (default 700 × 450) unless the options say
otherwise:

```ts
import { toImage } from '@mk7s/holochart';

const url = await toImage({ data, layout: { width: 600, height: 300 } }, { scale: 2 });
```

## Exporting the figure as JSON

`chartToJSON(chart)` exports the figure itself as JSON-safe data, with typed arrays in Plotly's
base64 encoding. `JSON.stringify` turns the result into text, and `fromJSON` loads it back:

```ts
import { chartToJSON, fromJSON } from '@mk7s/holochart';

const saved = JSON.stringify(chartToJSON(chart));
const restored = fromJSON(el, saved);
await restored.ready;
```

`chartToJSON` is a function, not a method: pass it the chart. See
[Saved figures](/fundamentals/data-formats#saved-figures).

## Not supported

- **Rendering without a browser engine.** Export still uses WebGL2. On a server,
  [`@mk7s/holochart-export`](./ssr#export-files-from-node-js) runs the same exporters in headless
  Chromium, without a display.
- **Clipboard.** Holochart has no copy-to-clipboard action for the image or the data.
