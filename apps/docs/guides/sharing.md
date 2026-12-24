---
title: Sharing charts
description: Private fragment links, published charts, iframe embeds and static previews.
status: draft
since: 0.1.0-alpha.1
---

# Sharing charts

A private link carries the figure after `#`. Other people can open and draw it, but their
messaging apps never see the figure when they fetch the preview. Treat the URL itself as
sensitive. Anyone who has the full link can read the data.

Publishing is separate. It uploads a snapshot and makes it available to anyone with the
short link. Save the delete token immediately. The service does not show it again. A host
with preview rendering enabled also serves a static image. Deleting the chart removes that
image from the service. It cannot remove copies other services have already saved.

## Share a live chart

Open **Share** beside the chart preview in the playground or a shared viewer. You can copy
the link, download an image, or copy the chart for slides. The playground also offers
**Publish…**, which asks you to confirm before it uploads the chart and its data.

In your own Holochart app, enable the modebar button with `config.shareable: true` or add
`'share'` to `layout.modebar.add` on a trusted figure.

## Embed a chart in HTML

Choose **Copy web component** in the **Share** menu on a docs example or gallery page. From
the library's Share menu, **Publish or get embed code…** opens the playground with the same
option. Paste the snippet into your page. It contains the figure's data and loads the
versioned Holochart scripts from jsDelivr. Copying the snippet requires no upload. If you embed
several charts on one page, include each script once and keep a `<holo-chart>` tag for each figure.
The snippet supports the traces supplied by the classic scripts, including the 3D and geographic
add-ons.

To copy an iframe, publish the chart and choose **Copy embed code** on the published view.
Use the iframe where the host accepts an iframe tag. The web component needs a page that
allows your own script tags and custom elements.

## Where a shared chart is live and where it is a picture

The local stage passed two-origin browser checks for live iframes, image fallback and
server-rendered discovery on Dec 8, 2026. The static HTTPS preview restores private links but
does not accept uploads. The table stays unverified until a stable hosted short link is available
to providers.
Supporting oEmbed does not guarantee that a service will accept a new provider.

| Service   | Live iframe or image |
| --------- | -------------------- |
| Notion    | Not yet verified     |
| Medium    | Not yet verified     |
| WordPress | Not yet verified     |
| Ghost     | Not yet verified     |
| Discourse | Not yet verified     |
| Substack  | Not yet verified     |
| GitHub    | Not yet verified     |

After deployment, test with one short link and one private fragment link. Record the host,
date, link type, rendered result and screenshot for each service. Check the published link
in the [Iframely debugger](https://iframely.com/debug) before submitting it for
[provider review](https://iframely.com/help/427627-how-to-become-an-iframely-rich-media-provider).
Published pages advertise the separate iframe origin via `rel="iframely"` as well as oEmbed.
Iframely asks for a production site, working user examples and visible terms and privacy policies.
Use the [Embedly provider form](https://embed.ly/providers/form) for its separate review. It
needs a public oEmbed endpoint, reachable example URLs and an HTTPS iframe that fits narrow
containers. Local discovery or iframe tests do not confirm either provider accepted the site.

## Iframe resize messages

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

The default height is 450 px. The iframe supports `?height=…` and
`?theme=auto|light|dark|<name>`. The default keeps the published theme, and theme overrides
never change the static preview. Use a named [built-in theme](/themes/) to lock a particular look.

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

You can [share a theme without a chart](/themes/builder/) as a private link. Its viewer
shows example data so the recipient can see the theme.
