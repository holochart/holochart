---
title: Sharing charts
description: Share a chart as a private link that carries its own data, embed it in your page, or publish it through a sharing service you run.
status: complete
since: 0.1.0-alpha.1
---

# Sharing charts

A private link carries the whole chart, including its data, inside the link itself. The
recipient opens it in a browser and gets the live chart. Nothing is uploaded, and no account or
server is involved.

| You want                        | Use                                         | Needs a sharing service |
| ------------------------------- | ------------------------------------------- | ----------------------- |
| Send someone a live chart       | [Private link](#share-a-private-link)       | No                      |
| Put a live chart in your page   | [Web component](#embed-a-chart-in-html)     | No                      |
| Put a chart in slides or a post | [Image or PowerPoint](/guides/export)       | No                      |
| Short link, iframe, preview     | [Publishing](#publish-through-your-service) | Yes                     |

::: info No public sharing service yet
Holochart doesn't run a service that stores charts. On mk7s.dev, **Publish…** answers that
publishing is not available. Private links, web components and downloads all work without it.
:::

## Share a private link

Open **Share** beside any example, in the gallery, in the playground or in the shared viewer, and
choose **Copy private link**. The same menu copies the chart for slides and downloads it as an
image or PowerPoint file.

To get the menu in your own charts, set `config.shareable: true`, or add `'share'` to
`layout.modebar.add`. A chart with `config.untrusted: true` never shows it.

The link opens the viewer on mk7s.dev. The figure is after the `#`, a part of the address that
browsers don't send to the server, so neither the site nor the preview bot of a messaging app
receives it. That has three effects:

- **The link is the data.** Anyone who has the full link can read every value in the figure, so
  treat it like the file it came from. You can't revoke it.
- **Previews are generic.** An app that unfurls the link shows a Holochart card, not your chart.
- **Size is limited.** A link can be up to 64 KiB, after compression. Some apps cut long links
  much earlier, so test a big one where you mean to send it. For a larger chart, send an image or
  the figure as JSON.

### Create links from code

```js
import { createShareLink, createSharePayload } from '@mk7s/holochart/share';

const payload = createSharePayload(figure, { holochart: '0.1.0-alpha.0' });
const result = await createShareLink(payload, 'https://mk7s.dev/holochart/v/');
if (result.kind === 'link') console.log(result.url);
else console.log(`Too large: the limit is ${result.limit} bytes`);
```

`holochart` is the version the figure was made with. To share a chart as it looks now, with its
current zoom and data, pass the chart to `chartToSharePayload` instead. In Python, call
[`share(fig)`](/python/api#share-a-chart); on the command line, run
`npx -p @mk7s/holochart-export holochart share figure.json`.

## Embed a chart in HTML

Choose **Copy web component** in the **Share** menu on a docs example or gallery page, and paste
the snippet into your page. It contains the figure's data and loads the versioned Holochart
scripts from jsDelivr. If you embed several charts on one page, include each script once and keep
a `<holo-chart>` tag for each figure. The snippet supports the traces supplied by the classic
scripts, including the 3D and geographic add-ons.

Your page has to allow its own script tags and custom elements. Where a site only accepts an
image, [export one](/guides/export).

## Publish through your service

Publishing uploads a copy of the chart to a sharing service, which returns a short link. Anyone
with the link can see the chart and its data. A service can also serve an image of the chart, so
link previews show it, and a page to embed as an iframe.

You need to run the service yourself. There are two ways:

- **The [render container](/guides/hosted-rendering#render-a-published-chart)** stores charts and
  serves them as images over HTTP. It has no viewer page or iframe.
- **The [sharing server](https://github.com/holochart/holochart/tree/main/deploy/sharing)** adds the
  viewer, short links and iframes, and needs a copy of this docs site beside it. Its README covers
  the setup. It has been tested on local machines, not yet as a public service.

The rest of this section applies to a docs site with the sharing server behind it.

Open **Share** in the playground, choose **Publish…** and confirm. Save the delete token
immediately: the service does not show it again. Deleting the chart removes it and its image from
the service, but not the copies other sites have already saved.

From Python, `share(fig, publish=True, endpoint='https://charts.example/holochart/api/shares')`
asks for confirmation and then uploads the figure.

### Embed as an iframe

Publish the chart and choose **Copy embed code** on the published view. The default height is
450 px. The address supports `?height=…` and `?theme=auto|light|dark|<name>`. The default keeps
the published theme, and theme overrides never change the static preview. Use a named
[built-in theme](/themes/) to lock a particular look.

### Iframe messages

The embed sends `{ type: 'holochart:resize', version: 1, height }` after initial load and when
the interactive chart replaces the fallback. Use the configured embed origin, not the origin
of the docs site, to authenticate it. Check that the sender is the iframe you created.

```js
window.addEventListener('message', (event) => {
  if (event.origin !== new URL(iframe.src).origin || event.source !== iframe.contentWindow) return;
  const data = event.data;
  if (
    data?.type === 'holochart:resize' &&
    data.version === 1 &&
    Number.isInteger(data.height) &&
    data.height >= 240 &&
    data.height <= 1200
  ) {
    iframe.height = String(data.height);
  }
});
```

With `theme=auto`, a same-origin iframe follows its embedder's CSS `color-scheme`. Where the
browser does not expose a cross-origin page's CSS setting, the iframe follows browser
preference. If your site has its own theme toggle, tell the iframe its current mode on load
and again when the setting changes.

```js
iframe.contentWindow.postMessage(
  { type: 'holochart:color-scheme', scheme: 'dark' },
  new URL(iframe.src).origin,
);
```

## Share a theme

You can [share a theme without a chart](/themes/builder/) as a private link. Its viewer
shows example data so the recipient can see the theme.
