---
title: Exporting images
description: Export charts as PNG, JPEG, WebP, editable SVG, single-page PDF or a PowerPoint deck, and save the figure as JSON.
status: complete
reviewed: 2026-12-08
---

# Exporting images

`chart.toImage()` renders a chart and resolves to a data URL, ready for a download or an upload.
Image formats can also go in an `<img>`. It works like Plotly's `toImage`, with the same options.

PNG, JPEG and WebP files carry the chart's accessible name and description in XMP metadata.
SVG files include a `<title>` and `<desc>`. Some editors discard metadata on paste or import,
so check the alt text in the receiving app before sharing an accessible document.

When self-hosting the classic build, serve `holochart-raster.iife.min.js` beside
`holochart.iife.min.js`. The raster companion loads on the first raster or CSV export, or when
an opt-in export button needs to report its result.

```ts
const url = await chart.toImage({ format: 'png', width: 1200, height: 600, scale: 2 });
document.querySelector('img')!.src = url; // 'data:image/png;base64,…'
```

<Example id="export/to-image" :height="520" />

## Copy an image or download plotted data

<Since version="0.1.0-alpha.1" />

Add `copyImage` and `downloadCsv` to `config.modeBarButtonsToAdd` to show both buttons beside the
camera. Copy uses the chart's usual PNG export and needs a secure page with clipboard access.
If the browser denies it, use the camera button to download the image instead.

The CSV contains the visible traces' plotted data tables, even when accessibility tables are
turned off. It includes rows beyond the accessibility preview and names each trace when more
than one table is present. To download without the modebar, call `await chart.downloadCsv('revenue')`.

## Options

| Option          | Default            | What it does                                                                                                           |
| --------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `format`        | `'png'`            | `'png'`, `'jpeg'`, `'webp'`, `'svg'`, `'pdf'` or `'pptx'`.                                                             |
| `preset`        | the chart's look   | `'slide-16:9'` or `'slide-4:3'` uses the light `slide` theme and the `presentation` lighting preset.                   |
| `projection`    | `'standard'`       | With a slide preset, `'standard'` sets the base font to 24 px and `'large'` sets it to 32 px.                          |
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

<Since version="0.1.0-alpha.1" />

```ts
await chart.downloadImage({ format: 'svg', filename: 'revenue' });
```

SVG keeps common 2D marks as paths, rectangles and circles, and standard chart labels as editable
text. Horizontal, vertical and radial area fills keep their editable gradient stops. Hatches and
dots on supported rectangles, areas and wedges remain editable pattern tiles. Padded and rounded
wedge primitives keep their gaps and corners as editable paths. Lines with per-point colors or
varying segment widths use editable outlines and gradient stops. Registered SVG marker symbols
and markers colored by a continuous scale also retain their vector geometry. Wrapped labels
stay editable at the line breaks used on screen. Holochart embeds the font files used by the chart
when it can read them and keeps an absolute font reference otherwise.
The `scale` option sets the SVG's outer dimensions and the resolution of any raster layers.
Vector layout uses the original chart dimensions.

Images, heatmaps, 3D and 2.5D scenes, and DOM-rendered traces stay raster. Marker batches with image
sprites or `text:` glyphs also use raster. The exporter embeds these as PNG
layers labeled with `data-holochart-raster`, so the rest of the chart stays editable.

### Single-page PDF

<Since version="0.1.0-alpha.1" />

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
SVG embeds as PNG remain raster in PDF. Patterned fills and lines with translucent color
gradients also use PNG layers in PDF.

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

## Copy for slides

<Since version="0.1.0-alpha.1" />

Open **Export options** in Share, the gallery, or the playground. Choose **Slides 16:9**
(1920 × 1080) or **Slides 4:3** (1440 × 1080). Both pair the `slide` theme with the `presentation`
lighting preset for 3D charts. Projection text sets a 24 px or 32 px base size, with a larger
title. The options apply to the next download or copy, without changing the live chart.

```ts
await chart.downloadImage({ format: 'svg', preset: 'slide-4:3', projection: 'large' });
```

Explicit `width` and `height` in code override the preset dimensions. In the menu,
**Current chart** keeps the original style and size for PNG and SVG downloads. A PowerPoint deck
still defaults to the 16:9 slide preset. **Copy for slides** writes a PNG at twice the slide
dimensions, with 16:9 sizing even when keeping the original style. On browsers
that accept SVG clipboard data, it also writes a native-size SVG as a second representation of
the **same** clipboard item. The receiving app picks a format. Self-hosted classic builds need
`holochart-slides.iife.min.js` beside `holochart-share.iife.min.js` for the export controls.

Copying needs a user click in a secure browser context. If a browser refuses the combined write,
use **Copy slide as PNG only**. If it denies image copying altogether, use **Download PNG** or
**Download SVG** and insert the file in the receiving app. SVG remains subject to [browser
clipboard support and sanitization](https://developer.chrome.com/blog/svg-support-for-async-clipboard-api).

On Dec 8, 2026, Chromium read both representations from the clipboard at the stated dimensions
and successfully retried a rejected SVG write as PNG only. On Linux, Playwright Firefox accepted
a native 3840 × 2160 PNG write without fetching the SVG exporter, and Playwright WebKit accepted
a native write containing both formats. The Firefox and WebKit checks did not read the system
clipboard back or test Safari. These results do not establish what a receiving app retains. The
Google Slides and Docs checks below passed the original image
payloads through the browser automation clipboard to the actual editors. Direct system
clipboard handoff between tabs was not available in these checks.
To test an app, copy the same chart over HTTPS and paste into a blank deck or document. Record the
platform, app and browser versions, then check whether the pasted object kept vector marks or
became a single picture. Try **Copy slide as PNG only** if a combined clipboard item cannot paste.

| Receiving app        | Platform            | Paste result                                                                                                                                                             |
| -------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Microsoft PowerPoint | Windows             | Not verified                                                                                                                                                             |
| Microsoft PowerPoint | macOS               | Not verified                                                                                                                                                             |
| Keynote              | macOS               | Not verified                                                                                                                                                             |
| Google Slides        | Chrome 157 on Linux | Dec 8, 2026. Combined paste produced one picture, exported by Slides as a 2048 × 1152 PNG with no vector part. PNG-only pasted. SVG-only produced no image in this test. |
| Microsoft Word       | Windows and macOS   | Not verified                                                                                                                                                             |
| Google Docs          | Chrome 157 on Linux | Dec 8, 2026. Combined paste produced one inline picture, exported by Docs as a 2048 × 1152 PNG with no vector part. PNG-only added a picture. SVG-only did not.          |

## PowerPoint decks

<Since version="0.1.0-alpha.1" />

Choose **Download PowerPoint** in Share, the gallery, the playground, a shared chart, or Open
Data for a one-slide deck. It uses the slide settings you selected or defaults to 16:9.
Use `chart.downloadImage({ format: 'pptx', filename: 'revenue' })` for the same download in code,
or pass an array of figures to `toImage` for a deck. Each slide has an editable title and one picture
containing both an SVG and a PNG fallback. The chart summary supplies alt text and speaker
notes. Optional `shareUrls` go into the notes in slide order. A published `/c/<id>` short link also
makes its chart picture clickable. A `null` entry has no link.

```ts
import { toImage, type Figure } from '@mk7s/holochart';

declare const revenue: Figure, costs: Figure, revenueLink: string;

const deck = await toImage([revenue, costs], {
  format: 'pptx',
  preset: 'slide-16:9',
  shareUrls: [revenueLink, null],
});
```

`deck` is a PPTX data URL. Use the same slide presets as image export. In a deck, `width` and
`height` size the chart picture, while the preset sets the slide's aspect ratio. The chart is
a picture, not an editable PowerPoint chart. The published-chart viewer links the picture to the
public short URL. Web downloads do not include private chart links. A private link passed
explicitly in `shareUrls` stays as plain text in the notes. Export does not fetch or publish links.
Self-hosted classic builds need `holochart-pptx-export.js` and
`holochart-svg-export.js` next to the main script.

To update linked chart pictures in an existing deck, use
`holochart refresh slides.pptx --revisions revisions.json -o slides-updated.pptx`.
Map each old public short URL to the new URL you got after republishing. The refresh uses the
current link for any chart not in the map, and keeps the slide layout and title text in place.
Refresh updates the generated summary and URL in speaker notes without rewriting other paragraphs.
It also keeps the picture's original slide preset and projection text size. Use
`--projection standard` or `--projection large` to change the text size. For older exports,
or if an editor strips the saved settings, refresh uses the deck's aspect ratio and standard text
by default. If an editor keeps the picture link and only the PNG, refresh re-creates the SVG
and replaces the PNG. If the editor drops the link, that picture cannot be refreshed.
This runs in the CLI, not in PowerPoint or Google Slides.

PPTX import and clipboard paste are separate checks. On Dec 8, 2026, a two-slide deck opened in
LibreOffice Impress with both chart pictures, titles and notes intact. Google Slides converted
the same deck to a native presentation with both chart pictures, editable title text, alt text
and notes, including the supplied link. Both slides were checked in the editor. PowerPoint
and Keynote import are not yet verified. To check an importer, open the `.pptx` and record the
app version, whether it asks to repair the file, and whether it preserves the slide count,
picture, editable title, alt text and notes.

See [headless export](./ssr#export-files-from-node-js) for the CLI and Node API.

## Not supported

- **Rendering without a browser engine.** Export still uses WebGL2. On a server,
  [`@mk7s/holochart-export`](./ssr#export-files-from-node-js) runs the same exporters in headless
  Chromium, without a display.
- **Clipboard data values.** Copy for slides copies images, not the underlying data table.
