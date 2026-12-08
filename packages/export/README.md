# Headless Holochart exports

`@mk7s/holochart-export` renders a Holochart figure in managed headless Chromium. It reuses
Holochart's browser exporters for PNG, JPEG, WebP, SVG, PDF and PPTX and returns a Node `Buffer`.
No display, running web server, or in-page browser setup is needed.

## Install

Requires Node 22 or later.

```sh
npm install @mk7s/holochart-export
npx playwright@1.63.0 install chromium
```

On Linux, use `npx playwright@1.63.0 install --with-deps chromium` if the Chromium system libraries
are not already present. [Playwright browser installation](https://playwright.dev/docs/browsers)

## Node API

```ts
import { writeFile } from 'node:fs/promises';
import { render } from '@mk7s/holochart-export';

const figure = { data: [{ y: [2, 5, 3] }], layout: { title: { text: 'Revenue' } } };
await writeFile('revenue.svg', await render(figure, { format: 'svg', width: 640, height: 360 }));
```

`render` accepts figure objects or JSON text, including saved figures with encoded typed arrays.
It starts and closes Chromium for one export. For repeated or concurrent exports, reuse the browser
with `createRenderer()`. Each job runs in a new context.

```ts
import { createRenderer } from '@mk7s/holochart-export';

const renderer = createRenderer({ timeout: 60_000 });
try {
  const a = await renderer.render({ data: [{ y: [1, 3, 2] }] });
  const b = await renderer.render({ data: [{ y: [2, 1, 3] }] }, { format: 'pdf' });
  // a is a PNG Buffer and b is a PDF Buffer.
} finally {
  await renderer.close();
}
```

`width` and `height` are CSS pixels. `quality` sets JPEG or WebP encoder quality from 0 to 1.
`scale` controls image resolution, except in PDF where it increases the resolution of raster
layers without changing the physical page. Browser launch and each render have a 30-second
timeout by default. Set `timeout` or supply `executablePath` for a custom Chromium install.

## CLI

Make a PowerPoint deck by passing a single figure or an array of figures to `render` with
`format: 'pptx'`, or by passing the equivalent JSON to the CLI. The default is widescreen.

```sh
holochart export figures.json --format pptx --preset slide-4:3 -o charts.pptx
```

The CLI also accepts `{ "slides": [...], "shareUrls": [...] }`. Optional share URLs are written
to the speaker notes without making a network request. Published `/c/<id>` short links also
make the chart picture clickable. The deck contains editable slide titles and picture charts
with SVG and PNG representations, not editable chart data.

Refresh the linked chart pictures in an existing deck without rebuilding its slides:

```sh
holochart refresh charts.pptx --revisions revisions.json -o charts-refreshed.pptx
```

`revisions.json` is an object whose keys are the old published short URLs and whose values
are the short URLs returned after republishing. Publications are immutable. Without a mapping,
refresh renders the linked revision again. The default publication base is
`https://mk7s.dev/holochart/`. For self-hosted charts pass `--share-base` once per trusted base.
Refresh retrieves published figure records from those bases and renders them locally. It
preserves slide dimensions, picture placement, editable slide titles, and unrelated contents.
The programmatic equivalent is `refreshDeck(pptxBytes, { revisions, shareBases })`.

```sh
npm exec -- holochart validate figure.json                  # issues, fixes and docs links
npm exec -- holochart validate figure.json --format json    # one JSON report on stdout
npm exec -- holochart validate figure.json --fix -o fixed.json
npm exec -- holochart render figure.json -o figure.png --width 1200 --height 600
npm exec -- holochart describe figure.json                  # name, summary, data tables
npm exec -- holochart convert plotly.json -o figure.json    # Plotly in, loss report on stderr
npm exec -- holochart schema -o plot-schema.json
```

`render` (also `export`): the file extension chooses the format, or pass `--format`. Use `-` for
the figure path to read stdin. Output goes to stdout when `-o` is omitted or set to `-`.

For a chart that should be visible before JavaScript loads, render a poster from the same figure.

```sh
holochart render revenue.json --poster -o revenue --width 640 --height 400
```

`-o` names a file stem. This writes `revenue.svg` for a fully vector figure, or `revenue.webp` and
`revenue@2x.webp` for a figure with raster layers. The WebP posters are lossless. In both cases,
`revenue.html` contains the chart's description as alt text and a box with the poster's dimensions.
Copy the fragment into the initial page HTML and call `createChart` on its container with the
same figure.
Keep the image files alongside the page, or update the URLs in the fragment. The chart takes over
the box when it has drawn. You can also author your own inline SVG as the poster.

`validate` checks against every built-in trace type, geo and graph included, and also looks for
valid figures that are probably wrong (a log axis with data at or below zero, all points outside
a fixed range; `--no-suspicious` skips this). Each issue names its fix (a JSON Patch, in the JSON
report) and its docs page. `--fix` applies the safe fixes, `--fixes all` the guesses too. The
exit code is 1 when an error remains, or on any issue with `--strict`.

`describe` prints the chart's accessible description as Markdown (`--format json` for JSON).
`convert` renames the trace types Holochart draws under another name (`scattergl`), writes older
forms the current way (`title: 'T'`), removes what Holochart ignores, and lists every loss.

Figures are **untrusted by default**: size limits apply, and links, URLs outside
`config.allowedOrigins` and custom modebar buttons are removed (`config.untrusted`). Pass
`--trusted` for a figure you wrote. `validate`, `convert` and `schema` work without Chromium.

The same checks from Node, with no browser:

```ts
import { convertPlotlyFigure, repairFigure, validateFigure } from '@mk7s/holochart-export';

const { valid, issues } = await validateFigure(json); // untrusted unless { untrusted: false }
```

`describeFigure(figure)` and `render(figure, { untrusted: true })` start Chromium.

## Scope

The renderer supports the built-in chart bundle, including 3D traces. Optional geo and graph
packages and custom JavaScript callbacks are not loaded. The render context serves only the
installed chart assets and makes no outbound requests. Use `data:` URLs for figure images
instead of remote URLs or file paths.

### Share without uploading

`holochart share figure.json` prints a private viewer URL. Use `--viewer` to override
the viewer for a self-hosted deployment. The chart is stored after `#`, not sent to the
host. The command needs neither Chromium nor a working publishing service.
