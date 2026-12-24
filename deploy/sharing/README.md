# Local reference sharing service

Start the docs and build the viewer runtime. Then run this loopback-only server with a private
store directory.

```sh
node --conditions=source deploy/sharing/server.ts \
  --docs http://127.0.0.1:5189 --port 5193 \
  --store /path/to/private/shares --stats-dir /path/to/private/counts --preview
```

`--preview` needs the local Playwright Chromium and the built script-tag bundle. Without that
option pages still have helpful text and render interactively, but have no chart image. An
operator can pass `--report-url` for an actual abuse reporting destination.

## Stage behind Cloudflare

For a local run with two distinct origins and TLS-independent staging checks, use two terminals
after building the chart packages and installing Chromium:

```sh
node deploy/sharing/stage-docs.mjs
node deploy/sharing/smoke-stage.mjs
```

The first command builds only the sharing pages from their actual source in production mode.
The second uses temporary records and ports. It checks signed ingress, oEmbed, third-party
iframes, static fallbacks, daily counts and deletion. It also restarts the origin before and
after deletion to check that the private volume preserves both live charts and tombstones.
For browser tests that visit the static artifact directly, use `--pages-output` and serve the
result with `wrangler pages dev <output>`. This applies the Pages CORS headers for the opaque
iframe. VitePress's own preview does not apply those headers, while the signed smoke supplies
them through its local edge adapter.
Set `SHARE_STAGE_DOCS` to a local full docs preview or to the bare HTTPS origin of a Pages
preview to exercise its real asset responses through the local edge adapter.
Set `SHARE_STAGE_PYTHON` to a Python executable with `holochart-py` installed to exercise
the actual Python client against that same signed ingress. It checks refusal without consent,
explicit publication, the saved chart and its PNG, and 410 after cleanup. The delete token
stays in the Python process.

For a static Cloudflare Pages preview, export to a new directory and deploy on a **preview**
branch, not `main`. This checks the real HTTPS viewer and its asset headers, without publishing
charts or exposing a public upload endpoint.

```sh
node deploy/sharing/stage-docs.mjs --pages-output /tmp/holochart-sharing-preview
wrangler pages deploy /tmp/holochart-sharing-preview \
  --project-name holochart-docs --branch v4-l-sharing-stage
```

After deploying, set `SHARE_CHECK_BASE` to that deployment's `/holochart/` URL and run
these checks:

```sh
node deploy/sharing/check-static.mjs --preview
node apps/docs/scripts/check-share-browsers.mjs
```

The first checks the static pages, immutable caching and CORS on the versioned renderer assets,
and that the upload route refuses requests. Use `--fixtures` on the browser checker to print two synthetic
URLs for manual testing in Safari and in messaging clients. Check the actual pasted or
delivered link and confirm the viewer shows the expected range, rather than relying on
the text shown in the message composer. Record application, version, URL length and outcome.

The viewer, its fonts, and its relative companions use a single content-addressed
directory under `viewer-assets/v/`. Its `version.json` pointer is for smoke checks
and is not needed on the chart's startup path. The sharing origin puts the small
embed bootstrap in the document with a matching CSP hash. The stable `embed.js`
URL still revalidates for older running origins.

Keep the existing Pages site for static files. On a persistent Node host, start the sharing
origin against a **private** mounted store, behind TLS ingress. Configure the same randomly
generated secret as `HOLOCHART_EDGE_KEY` on Node and `SHARING_EDGE_KEY` on the Worker.

```sh
HOLOCHART_STORAGE_MB=20000 node --conditions=source deploy/sharing/server.ts --preview \
  --store /var/lib/holochart/shares --stats-dir /var/lib/holochart/counts \
  --public-origin https://charts.example --embed-origin https://embeds.example \
  --report-url https://charts.example/report
```

`HOLOCHART_STORAGE_MB` caps the space that published charts take, in blocks of 4 KiB. Past it,
publishing answers 507, after expired charts have been removed to make room. Set it below the
volume's size: the counts and temporary files are not included, and without it there is no limit.

This command is loopback-only unless you explicitly pass `--listen`. Point the HTTPS ingress
only at that port. Deploy the edge code in `deploy/cloudflare/worker.js` on the **staging**
public and dedicated embed hostnames. Set `PUBLIC_ORIGIN`, `EMBED_ORIGIN`, `DOCS_ORIGIN`
and `SHARING_ORIGIN` to their actual HTTPS origins. The last one is the protected Node ingress,
not the public site. Replace the example report destination with a monitored channel.

Only share, stats, attribution, preview and oEmbed endpoints go to Node. The embed host serves
only the viewer and its assets, published reads, and attribution. The edge overwrites forwarding
headers and omits cookies and referrers on sharing requests. The backend checks the shared key
and allowed site before reading the request body. The forwarded client IP is used in memory for
per-client rate limiting only. Do not enable request logging with headers or bodies at ingress.

The filesystem adapters are single-instance. Use a durable volume, avoid routing two writers
to it and keep a recovery copy secured from public access. At startup the origin probes
writes and atomic replacement on the configured volume, including the hard links used for
exclusive chart creation, then removes its probe. Do not configure CDN caching for
share routes. Confirm response `Cache-Control: no-store` and HTTP 410 for the page, PNG,
JSON and oEmbed after deletion. Rollback is removing the sharing variables and extra hostname
route while leaving the static Pages deploy intact. The private data directory is unaffected.

Counts store only the UTC day and totals per event type. The reference server does not write
access logs. Counts represent requests, including potential bots, not unique viewers. Inspect
the daily JSON files directly or open `/holochart/guides/sharing-stats`.

## Public staging handoff

The Pages preview is static and does not accept publications. The canonical fragment viewer can
roll out through the [full docs deployment](../../docs/release/docs-hosting.md#how-its-published-current)
with sharing bindings unset. Do not use the sharing-only fixture for production because it
would replace the rest of the docs. The canonical viewer does not need the Node origin because
a URL fragment never reaches the server. After the full docs deployment, run both checks above
with `SHARE_CHECK_BASE=https://mk7s.dev/holochart/` and omit `--preview`.

Before exposing the sharing Worker,
choose the HTTPS staging public and embed origins, a Node host with one writer on a private volume,
and a monitored abuse URL. Record the host's storage and egress pricing and decide the limits and
published-chart policies under V4-R5. Run the two-origin smoke before pairing the Worker and Node
secrets. Once paired, use one synthetic public chart to verify the actual embed origin and its
headers, a preview cache miss after deletion, and the disabled request logging at both ingress
and the host. Keep that chart available for provider checks until the screenshots are captured.
Record the results under [External services](#external-services).

Run the same read-only protocol check used by the two-origin smoke on a synthetic chart at the
real staging host. It checks crawler discovery, the iframe origin and policy, matching PNGs and
`no-store` on all six routes. Repeat it with `--deleted` after deleting the test chart. The checker
does not publish anything, take a delete token, or mutate the store.

```sh
node deploy/sharing/check-published.mjs --url "$TEST_SHORT_URL" --embed-origin "$EMBED_ORIGIN"
node deploy/sharing/check-published.mjs --url "$TEST_SHORT_URL" --embed-origin "$EMBED_ORIGIN" --deleted
```

Before deleting the test chart, run the same browser check used in the local smoke against its
staging embed URL:

```sh
node deploy/sharing/check-embed-browser.mjs --url "$TEST_EMBED_URL"
```

It opens a real third-party iframe at 280, 480 and 800 px, checks resize and accessibility,
and confirms the PNG fallback with either JavaScript or WebGL2 unavailable. Each width starts
in a fresh browser context. Use `--first-draw-ms` once a first-draw budget has been set for the
chosen host and test conditions. Do not treat the loopback software-GL timings as that budget.

The live-data proof in `apps/docs/.vitepress/theme/live-share-data.ts` is deliberately not
connected to public publication. It demonstrates browser-only allowlisted CSV and JSON refresh
and leaves the last good result in place on failure. Parquet, preview refresh and operator UI
can be added after there are embed users asking for live data.

## External services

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
