# Headless Holochart exports

`@mk7s/holochart-export` renders a Holochart figure in managed headless Chromium. It reuses
Holochart's browser exporters for PNG, JPEG, WebP, SVG and PDF and returns a Node `Buffer`.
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

`width` and `height` are CSS pixels. `scale` controls image resolution, except in PDF where it
increases the resolution of raster layers without changing the physical page. Browser launch and
each render have a 30-second timeout by default. Set `timeout` or supply `executablePath` for a
custom Chromium install.

## CLI

```sh
npm exec -- holochart export figure.json -o figure.png --width 1200 --height 600
npm exec -- holochart export figure.json -o figure.pdf
npm exec -- holochart validate figure.json
npm exec -- holochart schema -o plot-schema.json
```

The file extension chooses the format, or pass `--format` explicitly. Use `-` for the figure path
to read stdin. Exports go to stdout when `-o` is omitted or set to `-`. Validation reports issues
on stderr and exits nonzero on errors, or on any issue with `--strict`. Both `validate` and
`schema` work without Chromium.

## Scope

The renderer supports the built-in chart bundle, including 3D traces. Optional geo and graph
packages and custom JavaScript callbacks are not loaded. The render context serves only the
installed chart assets and makes no outbound requests. Use `data:` URLs for figure images
instead of remote URLs or file paths.
