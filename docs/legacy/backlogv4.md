> **Archived (2026-12-15): not the current plan.** Kept for history and for the story IDs that code and commits cite. Current work is in [backlog.md](../../backlog.md); see the [legacy index](README.md).

# Holochart v4 backlog: sharing

One goal: make every Holochart chart easy to share, and make every shared chart bring someone
back to Holochart. A chart that can be sent as a link, unfurled in a chat, embedded in a post,
pasted into a slide or rendered into an email reaches people who would never find the library
on npm or PyPI. Written 2026-12-07 against commit 41a9908 (`npm-release-preflight`).

`backlogv2.md` is still the engineering plan and `backlogv3.md` the plan for why people pick
Holochart. This file does not repeat their open items. Where a v4 item needs one of theirs first,
it says so ("needs V2-D3"); the [ID map](#id-map-v2-and-v3-items-this-file-depends-on-or-changes)
lists every one.

Five tracks, in the order they were chosen:

| Track | Area                    | What someone can do when it is done                                        |
| ----- | ----------------------- | -------------------------------------------------------------------------- |
| L     | Links and embeds        | Send a link to a chart as they left it, or embed it live in a page         |
| F     | Drop a file, get charts | Turn a CSV or Parquet file into a chart and a link, with no code           |
| T     | Themes                  | See a chart that matches the app, notebook or page it sits in              |
| S     | Slides and documents    | Put a chart into PowerPoint, Keynote or Google Slides, crisp and described |
| R     | A hosted render service | Get an image of a chart from a URL, for chats, email, bots and READMEs     |

**Where things stand**

- **Saving a chart works; sharing one does not.** `chartToJSON` and `figureFromJSON` round-trip a
  figure, typed arrays included (`packages/runtime/src/json.ts:65, 86`). Zoom, pan and box or
  lasso selections are committed into `layout` as user relayouts that `uirevision` keeps
  (`packages/runtime/src/chart.ts:562-590`, `layout.selections` in
  `packages/core/src/layout/schema.ts:984`), so much of the view state is already in the saved
  figure. Whether a 3D orbit or a `view3d` tilt is saved too was not checked.
- **There is no share button, no link service, no embed page, no oEmbed endpoint and no Open
  Graph image for a chart.** The playground that V2-I1 plans with "state in the URL" is not
  started: `apps/docs/playground/index.md` is a stub and `apps/sandbox` is a dev-only example
  picker.
- **Export is good and growing.** `@mk7s/holochart-export` turns figure JSON into PNG, JPEG,
  WebP, SVG or PDF through headless Chromium, and ships a `holochart` CLI with `export`,
  `validate` and `schema` (`packages/export/src/cli.ts`). SVG export is a first slice (V2-D1);
  PDF is done (V2-D2). Clipboard copy and CSV download are not done (V2-D5), nor is the container
  image (V2-D3).
- **No slide format of any kind.** No PPTX, no Google Slides, no slide-sized preset. V3-D3's
  `presentation` preset makes 3D charts look finished but has nowhere to go.
- **Hosting exists for the docs only.** The docs deploy to Cloudflare Pages and a Worker serves
  them at `mk7s.dev/holochart` (`.github/workflows/docs.yml`, `deploy/cloudflare/`). The script
  builds are on jsDelivr and the docs link them. No storage, no rendering, no API.
- **Themes are per figure, never per host.** 17 theme names are built in
  (`packages/themes/src/index.ts:63`), and the default look is dark (ADR-021). Nothing reads the
  theme of the page, notebook or app around a chart. V2-F6 plans CSS-variable tokens and
  `template: 'auto'` from `prefers-color-scheme`, which a notebook's own light or dark setting
  does not change. In Streamlit, a figure carrying Streamlit's placeholder template is now drawn
  with plotly.py's default template, not Streamlit's theme colours
  (`packages/holochart-py/src/holochart/streamlit.py`).
- **The pieces for "drop a file" exist in parts.** Express parses CSV with pandas-like typing and
  infers numeric, date and categorical columns (`packages/express/src/data/csv.ts`,
  `packages/express/src/data/table.ts`). Parquet, Arrow figures and DuckDB-Wasm are V3-S3, not
  started.
- **A shared figure is untrusted input, and that is not handled yet.** Rich-text links are
  limited to safe protocols (`packages/core/src/text/richtext.ts:171`); V3-AG12's
  `config.untrusted` mode is not started. Nothing can be hosted before it is.
- **No plan mentions what hosting costs or who pays.** `backlogv2.md`, `backlogv3.md` and
  `plan.md` say nothing about funding, terms of service or abuse handling.

| Legend  | Meaning                                                                    |
| ------- | -------------------------------------------------------------------------- |
| P0      | Sharing does not work, or is not safe, without it                          |
| P1      | Planned; may slip to a following minor                                     |
| P2      | Stretch or exploratory; start only when its condition is met               |
| S, M, L | Hours; a day or two for one agent; a multi-agent wave (as in `backlog.md`) |
| XL      | Several waves. Split into stories before starting                          |

---

## Decisions for the owner

Recommendations first.

1. **One share format for every channel.** Links, embeds, the playground, preview images, slide
   exports and the render service all read the same versioned payload: the figure, its view
   state, its theme and the Holochart version (V4-L1). V2-I1's playground URL uses it too. One
   codec, one set of tests, no drift between "what the link shows" and "what the slide shows".
2. **Data stays in the link unless the user publishes.** By default a link carries the chart in
   the URL fragment, which browsers never send to a server, so sharing needs no upload and no
   storage (V4-L2). Uploading is a separate, explicit "Publish" step that says the data becomes
   public to anyone with the link (V4-L3). This keeps the default private and the hosting bill
   small.
3. **Host next to the docs, on a separate origin for embeds.** Cloudflare already serves
   `mk7s.dev/holochart`, so put published charts there too (object storage keyed by content
   hash). Serve embeds from their own origin (for example `embed.mk7s.dev`), with
   `config.untrusted` always on, so a hostile figure cannot reach the docs origin.
4. **Expect most unfurls to be an image, not a live chart.** Slack, Discord, LinkedIn and X show
   a title and an image for a link; only some sites (Notion, Medium, WordPress, Ghost and others,
   usually through Iframely or Embedly) embed an iframe. This is general knowledge and V4-L5
   must confirm it per service, but it means the preview image is what most people will see.
   That makes the render service's preview images (V4-R2) part of sharing, not an add-on.
5. **Attribution on hosted charts only.** Embeds and preview images from the hosted service carry
   a small "Holochart" mark that opens the chart in the playground. Charts in someone's own app,
   and every export, carry nothing unless the author opts in. The mark is what turns a shared
   chart into an advert; forcing it on self-hosted charts would turn users away.
6. **Opening a file never uploads it.** The "drop a file" page parses and queries in the browser
   (V4-F1). DuckDB-Wasm loads only on that page and never counts against the library's bundle
   budget.
7. **Follow the host's theme by default only for Holochart-native figures.** plotly.py figures
   always carry a template, and plotly.py itself does not follow a dark notebook, so changing
   their look by default would break the drop-in promise. Figures without a template follow the
   host's light or dark mode; plotly.py figures follow it with `theme="auto"` (V4-T1).
8. **Slides start as pictures.** A PPTX with the chart as SVG (PNG fallback), alt text and
   speaker notes covers every chart type and opens everywhere (V4-S2). Native, editable
   PowerPoint charts only make sense for simple types (V4-S3, P2). Google Slides gets PPTX import
   and paste first; a Google API integration needs OAuth app verification and is P2.
9. **Decide who pays before anything is hosted.** The render service and published links cost
   money per use. Recommended: free and rate-limited for public charts, funded by sponsorship;
   paid keys for private or high-volume rendering, which also remove the attribution mark; the
   same service free to self-host (V4-R4). V4-R5 measures cost per render first. Terms of
   service, a privacy policy and an abuse contact are needed before launch.
10. **Count sharing without tracking people.** Aggregate counts of links made, embed loads,
    preview fetches and attribution clicks, with no cookies and no stored IP addresses (V4-L9).
    Without them there is no way to tell whether sharing brings users.

---

## Track L: links and embeds

The core loop: a chart becomes a link, the link unfurls or embeds, and the embed leads back.

| ID    | Item                                                     | Pri | Size | Needs                 |
| ----- | -------------------------------------------------------- | --- | ---- | --------------------- |
| V4-L1 | Share payload: figure, view state, theme, version        | P0  | M    |                       |
| V4-L2 | Links that carry the chart in the URL fragment           | P0  | M    | V4-L1                 |
| V4-L3 | Published short links                                    | P0  | M    | V4-L1, V3-AG12, V4-R5 |
| V4-L4 | The embed page                                           | P0  | M    | V4-L3, V3-AG12        |
| V4-L5 | Unfurls: Open Graph, oEmbed, embed-provider registration | P0  | M    | V4-L4, V4-R2          |
| V4-L6 | A Share menu on every chart, with "Open in playground"   | P0  | S    | V4-L2, V2-I1          |
| V4-L7 | Share from Python, the CLI and the MCP server            | P1  | S    | V4-L2, V4-L3          |
| V4-L8 | Live embeds: data from a URL, refreshed                  | P2  | M    | V4-L4, V3-S2          |
| V4-L9 | Sharing counts that track no one                         | P1  | S    | V4-L3                 |

### V4-L1 — Share payload: figure, view state, theme, version · P0 · M

Evidence: `chartToJSON` saves the input figure (`packages/runtime/src/json.ts:65`); zoom and
selections are relayouts into `layout` (`packages/runtime/src/chart.ts:562-590`).

- [x] Check what interaction already writes into `layout`: axis ranges, `layout.selections`,
      legend visibility, the 3D camera (`scene.camera`), the 2.5D tilt (`view3d`), the active
      animation frame. Add a `view` section only for what is not saved already.
- [x] A versioned payload: `{ v, holochart, figure, view?, theme? }`, with a frozen v1 decode
      test. Functions in figures are evaluated or dropped as `chartToJSON` already does;
      serialization warnings are returned through the warning callback.
- [x] Show those warnings in the Share menu (V4-L6).
- [x] A compact encoding for links: deflate (the browser's `CompressionStream`) and base64url,
      typed arrays kept binary. Report the size before sharing. Shares V3-AG6's compact form.
- [x] Visual tests: gallery examples zoomed, orbited and selected, then round-tripped through the
      payload, match the original within the visual-test tolerance.

Acceptance: a chart someone has zoomed, orbited and selected in restores to the same view from
its payload.

**2026-12-07 progress.** The v1 transport and the ESM snapshot/restore helpers are documented
in [the payload contract](../share-payload.md). Playwright compares the restored zoomed,
selected scatter and orbited 3D scatter against the originals at the visual-test tolerance. The
scatter also checks hidden legend traces, the active frame indicator, and the saved theme.

**Gallery verification (2026-12-13).** The packaged ESM round-trip matrix now covers eight
interactive gallery examples. The added cases rotate the flight-route globe and zoom the polar
scatter with pointer gestures. The restored figures retain the changed projection rotation and
radial range in their layouts, and both charts match their pre-share images within the existing
visual tolerance in Chromium, Firefox and WebKit. The full Chromium bundle suite passed 120
tests with one opt-in clipboard skip.

### V4-L2 — Links that carry the chart in the URL fragment · P0 · M

- [x] Build links with `createShareLink`; return an explicit oversized result without producing a
      link. The provisional browser limit is 64 KiB for the entire URL. The channel limit still
      needs measurement.
- [x] A viewer page, `mk7s.dev/holochart/v/#<payload>`, that decodes the fragment in the browser.
      The fragment never reaches the server (decision 2).
- [x] The viewer shows the chart full-window, its `describe()` summary as visible text, and
      buttons to open it in the playground and to download PNG or SVG.
- [ ] Measure how long a URL survives in Slack, Teams, Gmail, Outlook, iMessage and the browsers,
      and set the limit from that. Above it, the Share menu offers to publish (V4-L3) instead of
      producing a link that breaks.
- [x] The playground's URL state (V2-I1) uses the same codec.

Acceptance: a zoomed 10k-point line chart shared as a link restores in Chrome, Firefox and Safari,
and a too-large chart gets the publish offer instead of a broken link.

**2026-12-07 progress.** The 10,000-point fixture navigated and restored its zoom through the
fragment in headless Chromium and Firefox. Network capture showed that the document request
omitted the fragment. The fixture is about 36 kB. A full-precision wave at the same point count
exceeds the provisional limit. WebKit launch was blocked by missing host libraries, so Safari,
the messaging clients, and the public viewer path remain open.

### V4-L3 — Published short links · P0 · M

- [ ] A "Publish" step that states plainly that the data is uploaded and visible to anyone with
      the link. Published charts get `mk7s.dev/holochart/c/<id>`.
- [x] Storage keyed by content hash, immutable; editing and publishing again makes a new id.
- [ ] No accounts in v4: publishing returns a delete token. Optional expiry. A size limit and
      per-client rate limits. A "report this chart" link on every page.
- [x] Every upload is validated with `config.untrusted` (V3-AG12) and rejected if it fails.
- [ ] Deleting removes the chart, its preview image and its cached copies.

Acceptance: publish, open, delete; the deleted link answers 410 and its preview image is gone
from the cache.

### V4-L4 — The embed page · P0 · M

- [ ] `/e/<id>`: the chart, its summary for screen readers, and the attribution mark (decision
      5). Height from the query string; a documented `postMessage` protocol so the host page can
      resize the iframe to fit.
- [ ] Its own origin (decision 3), a strict content security policy (`apps/docs/guides/csp.md`),
      `config.untrusted` always on.
- [ ] Loads only the trace packages the figure uses (the split script builds, V2-G4). Shows the
      preview image when scripts are blocked or WebGL2 is missing.
- [x] `?theme=auto|light|dark|<name>` (V4-T5).

Acceptance: an embed in a third-party page passes a CSP check and an accessibility audit, and
its first draw stays within a budget measured with the V3-W1 tooling.

### V4-L5 — Unfurls: Open Graph, oEmbed, embed-provider registration · P0 · M

- [x] Open Graph and Twitter card tags on link and embed pages: title from `layout.title`,
      description from `describe()`, image from V4-R2.
- [x] An oEmbed endpoint (`type: "rich"`, iframe HTML from V4-L4) with discovery `<link>` tags.
- [ ] Register with Iframely and Embedly, which many sites use for embeds. Check Notion, Medium,
      WordPress, Ghost, Discourse, Substack and GitHub by hand.
- [x] Fragment links (V4-L2) cannot have a chart preview, since the server never sees the chart.
      They unfurl as a generic Holochart card; the Share menu says so and offers to publish.
- [ ] A docs page, "Where a shared chart is live and where it is a picture", one row per service,
      verified by hand and dated.

Acceptance: that page, with a screenshot for each service.

### V4-L6 — A Share menu on every chart, with "Open in playground" · P0 · S

- [x] A modebar Share button, off by default for library users (`config.shareable`), on in the
      docs and gallery. The playground, shared viewer and live iframe expose Share in the viewer
      beside the chart. The menu offers link, playground, publishing, embed, image and slide
      actions for the current view.
- [x] Embed code in two forms: an iframe, and a `<holo-chart>` element (V2-G1) with the jsDelivr
      script.
- [x] Every docs example and gallery page gets the menu. V2-I1 lists "Open in playground" links;
      this makes them the same payload as everything else.

Acceptance: from any gallery page, at most three clicks give a working link, embed code or
playground.

**Web component checkpoint (2026-12-13).** The playground and chart viewer offer
**Copy web component** before publishing. The snippet uses the saved figure and a versioned
jsDelivr URL. It loads the geographic and 3D add-ons when the figure needs them. Chromium
verified the gallery's three-click path, geographic script selection, and a standalone chart
on a separate origin that blocks inline JavaScript. Its typed data, axis range and template
survived the handoff. The browser made no publication request.

Both classic lifecycle checks passed in Chromium, Firefox and WebKit. The ESM entry and
three existing sharing regressions passed in Chromium. The full Chromium bundle suite passed
100 cases and skipped one native clipboard case. Scoped verification and all 67 size gates
passed. The classic custom-element script is 979 bytes gzipped.

The current snippet covers the trace types in the public classic scripts. Optional graph,
tile-map and distribution traces still need classic companions to use this path. The browser
test substitutes local build artifacts for the CDN. Verify the public URLs after release.

**Docs and gallery checkpoint (2026-12-13).** Share → **Copy web component** now copies the
current example figure in two clicks, keeping the user on the same page and making no upload.
Chromium read the generated markup back from its clipboard and verified that geographic and
3D examples select their companion scripts. With clipboard writes blocked, the Scatter guide
example displayed a read-only snippet that selected all its text on focus. A gallery example
using an optional trace explained that a standalone component was unavailable. Its existing
playground handoff still passed. Six sharing browser cases passed against the local docs dev
server, along with scoped verification, tooling typecheck and the docs lint.

**Modebar and viewer checkpoint (2026-12-13).** Trusted docs examples add Share without
remounting the chart. Chromium opened the button by its accessible name, decoded the
gallery's current figure, and verified the button still shared the new trace after an
example replaced its figure. The docs Share menu remains available for examples that hide
their modebar. The library modebar still requires an opt-in.

The viewer owns Share outside its opaque renderer. Chromium exercised the published iframe
shell, checked a copyable URL and both embed snippets with clipboard writes denied, and
confirmed the renderer remains sandboxed. The private viewer exported PNG, SVG and
PowerPoint, the playground used its native clipboard for slides, and the oversized classic
chart reached the publication confirmation without uploading. Published hosts and public
CDN scripts still need release verification.

Scoped verification passed 388 unit tests. All 30 targeted interaction checks and five
visual comparisons passed, along with 15 packaged browser checks and one native clipboard
skip. All 36 API reports and 124 size gates passed.

### V4-L7 — Share from Python, the CLI and the MCP server · P1 · S

- [ ] `holochart.share(fig)` returns a fragment link; `holochart.share(fig, publish=True)` asks
      before uploading, then returns the short link. `HolochartWidget.share()` and a Share button
      in the widget.
- [x] `holochart share fig.json` in the CLI (`packages/export/src/cli.ts`, V3-AG3).
- [ ] A `share_chart` tool in the MCP server (V3-AG4) that returns a link and a preview image URL,
      so a chat client that cannot run the chart (V3-AG11's fallback) can still hand the user a
      chart.

Acceptance: a link printed in a notebook opens the same chart in the viewer.

### V4-L8 — Live embeds: data from a URL, refreshed · P2 · M

Start when V4-L4 has users asking for it.

- [ ] Published charts whose `datasets` point at a CSV, JSON or Parquet URL, fetched by the embed
      from allowlisted origins only (V3-AG12), refreshed on an interval or streamed (V3-S2).
- [ ] The preview image is re-rendered when the data changes, at a capped rate.

Acceptance: an embedded chart of a public CSV updates when the CSV does.

### V4-L9 — Sharing counts that track no one · P1 · S

- [ ] Aggregate daily counts: links made, charts published, embed loads, preview images served,
      attribution clicks, playground opens from a shared chart. No cookies, no stored IP
      addresses, no per-person identifiers.
- [ ] A public page that charts them, made with Holochart and shareable like any other chart.

Acceptance: the page exists and its counts can be checked against the service's own logs.

### Track L implementation checkpoint (Dec 7, 2026)

This records the local implementation and tests. It does not mark external rollout as complete.

| Story | Local progress                                                                                                                                                        | Still open                                                                                           |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| L1    | Versioned codec, frozen v1 fixtures, warning display, visual restore tests                                                                                            | Broader gallery sweep                                                                                |
| L2    | Isolated viewer and JSON playground, binary round trips, image export                                                                                                 | Hosted route, Safari and actual messaging-client limits                                              |
| L3    | Explicit upload consent, immutable store, expiry, one-time delete token, report-link configuration and tombstones                                                     | Public storage/CDN and real reporting destination                                                    |
| L4    | Interactive iframe, resize protocol, CSP, theme and static/accessible fallback. Chromium third-party iframe and no-JS image passed                                    | Public secondary origin, finer per-trace loading beyond the 2D/3D boundary and first-draw budget     |
| L5    | Published Open Graph/Twitter tags with local renders and summaries, discoverable oEmbed, generic fragment card and [verification matrix](../../apps/docs/guides/sharing.md) | Iframely/Embedly approval and dated external service screenshots                                     |
| L6    | Opt-in chart modebar, standard docs/gallery examples, playground handoff, iframe copy and image downloads                                                             | Web-component code depends on V2-G1. Copy for slides depends on V4-S1                                |
| L7    | Python/notebook, CLI and MCP share links, with explicit Python publication consent and optional inline MCP PNG                                                        | Hosted publishing from Python and broader notebook-host checks                                       |
| L8    | Bounded, allowlisted browser CSV/JSON polling prototype, tested on changing data and failures                                                                         | Public activation waits for demand. Parquet and re-rendering the published preview are not connected |
| L9    | Opt-in daily counters, persisted local totals and a shareable Holochart dashboard                                                                                     | Hosted public dashboard and deployment-level access-log policy                                       |

Verification included focused unit tests, Chromium docs/gallery and notebook tests, the classic
script's on-demand Share companion, Python and CLI fragments opening the expected charts, and a
local publish/embed/counter/delete smoke check. The latter found no axe WCAG A/AA violations in
the embed document. No public deployment or external service verification was performed.

The classic Share companion is about 21.5 kB minified and gzipped, loaded only on demand. The local
base script measured about 720.1 kB against its 712.5 kB budget. That budget was not changed.

Run the reference service with [the local sharing instructions](../../deploy/sharing/README.md).

### Track L verification and staging follow-up (Dec 7, 2026)

The 2D classic script is back under budget. The rebuilt entry is **711,555 bytes** at level-9
gzip against the unchanged 712,500-byte limit, down from 723,353 bytes. The 6,576-byte
accessibility companion keeps descriptions, insights, and visible tables available on demand.
Offline notebook builds supply it locally, and the packaged tests exercise both paths.

- **L1.** Four actual gallery figures restored through the viewer: grouped bars, heatmap,
  donut, and 3D scatter. The interaction pixel comparisons still cover zoom, selection and orbit.
- **L2.** The [static Pages preview](https://v4-l-sharing-stage.holochart-docs.pages.dev/holochart/v/)
  restored both 10k-point fixtures in Chromium, Firefox, and Playwright WebKit. The larger
  successful URLs were 62,376–64,201 bytes across the Node environments. The full-precision
  fixture was refused at 80,844–83,559 bytes. Neither macOS Safari nor messaging-app paste limits
  were measured.
- **L3–L4.** A local production-mode stage exercised two origins and a signed Node ingress.
  Publishing, isolated iframe rendering, static PNG with either JavaScript or WebGL2 off,
  and 410/no-store for the page, PNG, JSON and oEmbed after deletion all passed. Axe found
  no WCAG A/AA violations in the embed document. Six cold local Chromium software-GL
  iframe draws took 3.23–4.63 s across two runs. This is a baseline, not a production performance sign-off.
- **L5.** The two-origin stage checked the crawler HTML, absolute preview data and rich oEmbed.
  The hosted branch is static only. Provider registration and the seven service screenshots
  still need a durable public chart URL.
- **L6.** Cross-origin copied embed links now use the configured embed host, including when
  reopening someone else's published figure. Gallery and classic Share checks pass. The
  web-component and slide-code dependencies remain open.
- **L7.** The offline widget bundle and a real loopback Python consent/POST check passed.
  A newly built wheel ran in JupyterLite/Pyodide, printed a fragment link, and opened the
  expected chart on the hosted preview. Earlier CLI and MCP link checks still apply.
- **L8.** A real browser chart changed after the controlled CORS CSV fixture changed. Live
  polling remains off on published charts. Parquet and refreshed previews are unverified.
- **L9.** Every aggregate returned by the two-origin stage matched its durable JSON count.
  No request identity was written to those files.

The static viewer preview has no public upload service and uses `noindex`. The main
`mk7s.dev` deployment was not changed. Public publishing needs a durable HTTPS render/storage
origin, a monitored abuse destination, and the V4-R5 cost check. The
[local preview baseline](../perf/share-preview-baseline-2026-12-07.md) covers three figure
types. One local three-bar fixture
took 1.05–1.69 s to publish, stored 30,656 bytes including its 22,687-byte PNG, and reused that PNG
for both no-JS and no-WebGL2 fallbacks. This is not a hosted cost estimate.

### Track L verification and deployment, Dec 8, 2026

The [static HTTPS preview](https://v4-l-sharing-stage.holochart-docs.pages.dev/holochart/v/) was
redeployed from the current sharing sources. It is `noindex` and has no upload service. The
[dated deployment](https://f0d5075e.holochart-docs.pages.dev/holochart/v/) includes the isolated geo
renderer. No production Pages deployment, Worker route or upload endpoint was changed.

| Story | Verified                                                                                                                                                                                                                                                                                                                            | Still open                                                                                                                                   |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| L1    | Four gallery snapshots and packaged pixel comparisons covering zoom, selection, orbit, hidden legend traces and frame state. The frozen v1 fixtures still decode after deferring the fragment codec in ESM.                                                                                                                         | Interaction pixel comparisons for more gallery chart families.                                                                               |
| L2    | Chromium, Firefox and Linux Playwright WebKit opened both 10,000-point fixtures over HTTPS. The largest successful URLs were 62,376–64,201 bytes. The oversized playground fixture exposed the explicit publication prompt with no upload or private link.                                                                          | Native Safari and Slack, Teams, Gmail, Outlook and iMessage paste/open limits. Keep the browser limit provisional.                           |
| L3    | Signed two-origin stage published, opened, and deleted an actual example and its preview. The page, PNG, JSON, embed and oEmbed all returned 410 with `no-store`. The Worker dry-run passed.                                                                                                                                        | Durable HTTPS origin and private storage, monitored report destination, and V4-R5 policy and hosted cost sign-off.                           |
| L4    | Staging checked third-party iframe resize by sender and origin, zero axe WCAG A/AA findings, and PNG when JS or WebGL2 is unavailable. The HTTPS preview loaded the geo add-on and local 1:50m data for a map, without fetching the 3D add-on; the bar fetched neither. Three cold local software-GL iframe draws took 3.34–4.58 s. | Public secondary origin, a production first-draw budget and splitting the remaining 2D families.                                             |
| L5    | Staging verified crawler metadata, absolute preview image, preview dimensions and oEmbed discovery. HTTPS fragment routes serve generic metadata without the chart.                                                                                                                                                                 | Stable production short link, Iframely/Embedly review, and dated captures in the seven services.                                             |
| L6    | Gallery-to-playground handoff, opt-in classic Share companion, oversized playground consent and cross-origin iframe code passed. An oversized chart on another site now offers selectable figure JSON and a link to the playground with no upload.                                                                                  | Classic charts on other origins still lack a one-click oversized payload handoff. Web-component and slide options depend on V2-G1 and V4-S1. |
| L7    | The built CLI link opened its chart on the HTTPS preview; Python sharing tests and MCP tool tests passed. Earlier JupyterLite/Pyodide verification applies to the notebook path.                                                                                                                                                    | A hosted publication from Python and a durable preview URL from MCP. The current private tool can return an inline PNG.                      |
| L8    | A browser chart refreshed against the changing, allowlisted CSV fixture.                                                                                                                                                                                                                                                            | Public activation waits for embed demand. Published live data, Parquet and preview refresh are not enabled.                                  |
| L9    | Staging counters returned the same per-day totals as persisted JSON, and the dashboard rendered them.                                                                                                                                                                                                                               | Hosted count endpoints and ingress access-log verification.                                                                                  |

The classic 2D script is **711.61 kB** minified and level-9 gzipped against the unchanged
**712.5 kB** gate. The Share and accessibility companions now have separate gates. The PDF and
text engine are measured separately, the Chromium Node export API still passes its 4 kB gate,
and the full Node export and MCP packages have their own gates. The 60 packaged browser checks, 58 focused unit checks, three Python sharing checks and the local docs typecheck all passed. A full docs build also passed with a 12 GiB Node heap. The whole `pnpm size` check is
not green. The full ESM entry passes its 548 kB cap but exceeds its 531.56 kB working-room gate
at 540.44 kB. Six partial ESM entries and the optional globe chunk also remain above their caps.

### Track L follow-through, Dec 8, 2026

The [dated HTTPS preview](https://eb8ab06c.holochart-docs.pages.dev/holochart/v/) is static,
marked `noindex`, and refuses uploads. The production site and Worker routes were not changed.
The two-origin smoke uses this preview as its asset upstream while keeping chart records and
write traffic on loopback.

| Story | Verified in this pass                                                                                                                                                                                                                                                                                 | Still open                                                                                                           |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| L1    | The packaged ESM build restored a zoomed grouped bar, an orbited 3D scatter and a box-selected 2D scatter from the gallery with matching pixels. Synthetic scatter tests also checked legend visibility and the active animation frame.                                                               | The requested round-trip is covered. More families can extend the matrix.                                            |
| L2    | Both 10,000-point fixtures restored their zoom over HTTPS in Chromium, Firefox and Linux Playwright WebKit without the fragment reaching the server. The larger URL was 62,366–64,191 bytes. The full-precision input was refused. The browser check can now emit synthetic links for manual testing. | Native Safari and actual paste/open limits for Slack, Teams, Gmail, Outlook and iMessage.                            |
| L3    | Publication and preview survived an origin restart. Republishing the same figure reused its ID without changing its record or issuing another delete token. Deletion replaced the stored chart and PNG with a tombstone. All five public reads returned 410 with `no-store` after another restart.    | A durable public staging origin, private volume, monitored abuse destination and the V4-R5 cost and policy decision. |
| L4    | Fixed the forwarded client-IP header that caused Pages to refuse embed assets. The isolated iframe resized and drew through the local edge against the HTTPS preview. Axe reported zero A/AA violations, and no-JS and no-WebGL2 paths showed a PNG. Three local software-GL draws took 608–819 ms.   | Production embed origin and first-draw budget. Further 2D family splitting is still open.                            |
| L5    | The same smoke verified crawler metadata, the 1200×630 preview, oEmbed discovery and rich JSON. The static fragment page still serves only generic metadata.                                                                                                                                          | Iframely/Embedly review and dated service screenshots need a stable public chart URL.                                |
| L6    | Packed classic Share still loads its companion on demand. Gallery-to-playground and published iframe-copy tests passed.                                                                                                                                                                               | One-click oversized cross-origin handoff, V2-G1 custom-element code and V4-S1 slide copying.                         |
| L7    | The built CLI produced a link that opened the expected chart on the new HTTPS preview. Python sharing tests, the offline widget, and MCP tests passed.                                                                                                                                                | Hosted Python publication and a hosted MCP preview URL.                                                              |
| L8    | The browser prototype refreshed a chart from the changing allowlisted CSV fixture and stayed off for public embeds.                                                                                                                                                                                   | Wait for embed demand before activation. Parquet and published-preview refresh remain open.                          |
| L9    | The dashboard loaded and each daily total matched the durable counter file in the two-origin smoke.                                                                                                                                                                                                   | Hosted counter routes and verification of the host's ingress logging configuration.                                  |

The share codec and public-input guard now stay out of the initial ESM chart bundle. Use
`@mk7s/holochart/share` to opt in. Heuristic diagnostics and repair have their own core entry.
The classic 2D script fell to **709.73 kB** against **712.50 kB**. Full ESM fell from
**540.46 kB** to **536.12 kB**, below the unchanged **548 kB** cap but still **4.56 kB** over
the C9 working-room gate. Six partial ESM entries and the optional globe
chunk still fail. The six partial entries were also above their caps on a rebuild of the
committed baseline with the same tooling. No existing budget was raised.

The final pass recorded 64 packaged browser checks, nine docs viewer checks, 96 focused unit
checks and three Python sharing checks. The new ESM subpaths were present with their types in
the packed tarballs. The API completeness check still flags distribution trace exports and
the runtime's accessibility companion type outside the umbrella API.

### Track L verification and release gates, Dec 8, 2026

The [dated HTTPS preview](https://3b696439.holochart-docs.pages.dev/holochart/v/) is `noindex`
and rejects upload requests with 405. All 64 packaged browser checks passed. The Worker dry run
passed without changing routes. The sharing service remains off on the production site.

| Story | Verified in this pass                                                                                                                                                                                                                                                                                            | Remaining                                                                                                                               |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| L1    | Packaged round trips restored zoom, selection, 3D orbit, legend visibility and the active frame. Three interactive gallery fixtures matched pixels.                                                                                                                                                              | Extend the visual matrix as new chart families are added.                                                                               |
| L2    | Both 10,000-point fixtures restored zoom over HTTPS in Chromium, Firefox and Linux Playwright WebKit. The larger URL was 62,366–64,191 bytes and the full-precision fixture was refused. No document request contained a fragment.                                                                               | Native Safari, real messaging-client limits and the canonical production viewer.                                                        |
| L3    | Local signed ingress with real Pages assets passed consent, publication, persisted preview, deduplication, restart, and 410/no-store for five public reads after deletion.                                                                                                                                       | A durable public staging origin and volume, monitored abuse destination, and V4-R5 limits and policies.                                 |
| L4    | A third-party iframe resized and passed the tested WCAG A/AA axe rules. No-JavaScript and no-WebGL2 contexts showed the PNG. The three sampled first draws took 728–1,517 ms using local software GL.                                                                                                            | Dedicated public embed origin, real egress and first-draw budget, and further per-trace loading below the classic 2D, 3D and geo split. |
| L5    | The local short-link page sent crawler metadata and a 1,200 × 630 preview, and rich oEmbed referenced the separate embed origin. Private URLs showed generic metadata.                                                                                                                                           | Iframely and Embedly submission, and dated screenshots in the seven target services after there is a stable public chart.               |
| L6    | The classic Share dialog now opens an oversized chart in the cross-origin playground without an upload. Only the named tab on the expected origin receives it. The figure and restored zoom were visible, with the publish confirmation still pending. The JSON fallback remains for hosts that block the popup. | Custom-element and slides actions are still waiting on V2-G1 and V4-S1.                                                                 |
| L7    | Packed CLI, Python and MCP all opened the same two-bar figure on the static HTTPS viewer. The MCP test requested and received a locally rendered PNG. Three Python sharing unit checks passed.                                                                                                                   | A hosted publication check and a hosted preview URL for clients that require one.                                                       |
| L8    | The browser test changed the chart by updating an allowlisted CSV. Public polling stays off, including during the stage smoke.                                                                                                                                                                                   | Wait for embed demand. Parquet and preview refresh are not enabled.                                                                     |
| L9    | The local dashboard rendered the aggregate counts and the smoke matched them to the persisted UTC totals.                                                                                                                                                                                                        | Public counter routes and verification of real ingress logging settings.                                                                |

The L4 smoke recorded 2.88 MB of cold response bodies through the loopback adapter, which
decompresses upstream assets. The fixture's persisted record was 30,656 bytes, including a
22,687-byte PNG. These are V4-R5 inputs, not an estimate of production transfer or cost.
The [deployment handoff](../../deploy/sharing/README.md#public-staging-handoff) lists the owner decisions
needed before any public write route is enabled.

Full ESM is back under the unchanged C9 gate at **525,824 / 531,560 bytes**. Classic 2D,
core + scatter, graph, graph3d and the base globe chunk also pass. Basic, geo and decision tree
still fail the pre-existing partial-bundle gates. The
[size ledger](../release/bundle-size.md#follow-up-for-the-sharing-roll-out) records each result.

### Track L bundle fix and staging verification, Dec 8, 2026

The [updated HTTPS preview](https://ed86c364.holochart-docs.pages.dev/holochart/v/) is
`noindex` and does not accept publications. The canonical production viewer at
`mk7s.dev/holochart/v/` still returned 404. No production Pages deployment or Worker route was
changed. The Worker build passed a dry run.

| Story | Verified in this pass                                                                                                                                                                                                                     | Remaining                                                                                                          |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| L1    | Four interactive gallery figures restored with matching pixels within the visual tolerance, including the newly covered 2.5D turntable tilt and rotation.                                                                                 | Add other families as the codec grows.                                                                             |
| L2    | Chromium, Firefox and Linux Playwright WebKit restored zoom on two 10,000-point fixtures over HTTPS. Largest successful URLs were 62,366–64,191 bytes. Larger input was refused and no document request included the fragment.            | Native Safari, real paste/open limits in messaging clients, canonical viewer rollout.                              |
| L3    | Signed local ingress with real Pages assets verified publication, deduplication, persistence through restart and deletion. Both PNG URLs, the short link, embed, JSON and oEmbed all returned 410 with `no-store` after restart.          | Durable HTTPS staging origin and private volume, monitored report destination, and V4-R5 cost and policy sign-off. |
| L4    | A consumer-origin iframe drew and resized at 280, 480 and 800 px without horizontal overflow. Axe returned zero A/AA violations, and the static PNG loaded without JS or WebGL2. Six cold local software-GL first draws were 0.65–1.60 s. | Production embed origin and performance budget, and finer splitting below the 2D, 3D and geo builds.               |
| L5    | The crawler response now advertises Iframely on the separate embed origin as well as rich oEmbed and 1,200 × 630 preview metadata. The edge does not relay the Embedly referrer query to the sharing origin.                              | Provider registration and dated screenshots still require a durable public chart URL.                              |
| L6    | The packaged modebar loads its Share companion on demand. The docs run verified gallery handoff and oversized cross-origin transfer before consent.                                                                                       | V2-G1 custom-element code and V4-S1 slide copying.                                                                 |
| L7    | Packed CLI, Python and MCP links opened the same bar chart on the HTTPS preview. MCP returned a locally rendered PNG. The Python export test saved real PNGs alongside widget MIME and `nbconvert` rendered them.                         | Verify publication from Python and a durable MCP preview URL once the hosted service exists.                       |
| L8    | Changing allowlisted CSV data updated a real browser chart. Public polling stayed off.                                                                                                                                                    | Wait for embed demand before activation. Parquet and preview refresh are not enabled.                              |
| L9    | The dashboard loaded, and all daily totals matched the private store in the same smoke. The embed response uses `no-referrer`.                                                                                                            | Verify counters and ingress logging on the chosen host.                                                            |

The full `pnpm size` gate passes with no existing budget increases. All 93 rows passed on Node
26, and Node 22 also passed when checking the same artifacts. The working-room ESM entry is
521,397 / 531,560 bytes. Basic, geo and decision tree are now all below their limits. The
[size ledger](../release/bundle-size.md#all-sharing-bundle-gates-pass) records the exact bytes.
The [staging handoff](../../deploy/sharing/README.md#public-staging-handoff) includes a read-only checker
for the six deployed routes before and after deletion.

All 66 packaged browser checks, ten docs viewer checks, 1,020 focused unit checks and 11 Python
sharing/export checks passed. The API reports are current. The API completeness check now
verifies the distribution traces through their actual opt-in entry point rather than requiring
them in the default bundle.

### Track L release verification follow-up, Dec 8, 2026

The [current static HTTPS preview](https://a41ce6a2.holochart-docs.pages.dev/holochart/v/)
returned 200 with `noindex` and rejected upload requests with 405. The canonical viewer still
returned 404. Only the preview branch was deployed. The Worker dry run passed and no production
route or upload service was changed.

| Story | Verified in this pass                                                                                                                                                                                                                                          | Next external check                                                                    |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| L1    | The packaged browser suite restored grouped bars, box selection, 3D orbit and 2.5D tilt with matching pixels. A pipeline fix also keeps `chart.ready` from hanging when a lazy fill schedules a follow-up draw.                                                | Extend the visual matrix as new chart families are added.                              |
| L2    | Chromium, Firefox and Linux Playwright WebKit restored the 33,885- and 62,366-byte fixtures over the new HTTPS deployment. The 80,834-byte fixture was refused, and neither successful URL sent its fragment to the server.                                    | Native Safari and real paste/open limits in Slack, Teams, Gmail, Outlook and iMessage. |
| L3    | The origin now checks the configured volume for atomic writes at startup. The signed loopback stage confirmed deduplication, restart persistence and six 410/no-store responses after deletion.                                                                | Durable host and private volume, monitored abuse destination and V4-R5 sign-off.       |
| L4    | The isolated iframe now serves VitePress's page map so the viewer can recover if a route chunk needs reloading. Third-party layouts at 280, 480 and 800 px, axe A/AA checks and both PNG fallbacks passed locally.                                             | Dedicated HTTPS embed origin and a first-draw budget measured on the chosen host.      |
| L5    | The loopback stage verified crawler discovery, the separate iframe origin, rich oEmbed and matching 1,200 × 630 PNGs.                                                                                                                                          | Stable public chart for provider registration and dated service screenshots.           |
| L6    | The packaged modebar's on-demand loading and oversized cross-origin handoff passed. The Share button label is now translated in the ten built-in locales that translate Holochart-specific UI.                                                                 | Custom-element and slide actions still depend on V2-G1 and V4-S1.                      |
| L7    | CLI, Python and MCP links all opened the same chart on the updated HTTPS preview, and MCP returned a real PNG. In the signed stage, Python required explicit consent for publication. After token-based cleanup, the page, JSON and PNG returned 410/no-store. | Rerun against a hosted origin and verify a durable MCP preview URL there.              |
| L8    | The packaged browser chart refreshed against a changing allowlisted CSV with public polling still off.                                                                                                                                                         | Wait for demand. Parquet and preview refresh remain disabled.                          |
| L9    | The signed stage matched the public dashboard totals to the private UTC count file.                                                                                                                                                                            | Verify the deployed ingress and host logging configuration.                            |

All 78 enforced bundle limits passed on Node 22, with 15 additional measurements reported and
no raised limits. Full ESM was **520,597 / 531,560 bytes** against the working-room gate and
classic 2D was **711,875 / 712,500 bytes**. All 68 packaged browser checks passed.
All ten docs viewer checks and the tooling typecheck also passed. The API reports are current.
The full workspace coverage run was not green. Separate follow-up
is needed for the renderer boundary, runtime file-size, gallery taxonomy and config consumer
checks and a core property test timeout. The MCP and Share locale checks passed on retry.

### Track L rollout rehearsal, Dec 8, 2026

The rebuilt Node 22 distribution passed all **78 enforced bundle limits**, plus 15 reported
measurements. Full ESM was **520,616 / 531,560 bytes** and classic 2D was
**711,877 / 712,500 bytes**. No limits were raised. All **72 packaged browser tests** passed,
as did the 31-package API report check. No production route or upload service was changed.

| Story | New evidence                                                                                                                                                                                                                                                                                                                | Still open                                                                                                                        |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| L1    | Zoomed gallery heatmap and filled date-area chart now join the pixel round-trip matrix. Both passed, including restoration of the fill.                                                                                                                                                                                     | Broaden the matrix when new chart families are added.                                                                             |
| L2    | Chromium, Firefox and Linux WebKit restored 33,885- and 62,366-byte fixtures on the [updated HTTPS preview](https://65e3da14.holochart-docs.pages.dev/holochart/v/). The 80,834-byte figure was refused. The new static checker verified generic metadata, playground, asset CORS, `noindex` and upload refusal on preview. | The checker still reports canonical `/v/` as 404. Native Safari and the five messaging-client limits still need real client runs. |
| L3    | The static-only edge now rejects share writes itself. The signed stage repeated publication, deduplication, restart persistence, and all six 410/no-store tombstone checks. The Worker compiles in dry-run mode.                                                                                                            | Durable HTTPS origin and private volume, monitored abuse route and V4-R5 sign-off.                                                |
| L4    | The full iframe browser check can now run against a hosted URL. The signed loopback stage measured 789–865 ms across three cold software-GL widths, found zero axe WCAG A/AA violations, and verified both PNG fallbacks.                                                                                                   | Run the same check with a real staging embed origin and agree on the budget for that environment.                                 |
| L5    | Rechecked generic fragment metadata on HTTPS and Iframely, oEmbed and preview discovery through the signed stage.                                                                                                                                                                                                           | Use a stable public short link for provider submissions and the seven dated captures.                                             |
| L6    | The full browser suite passed the classic menu's on-demand download and transfer cases.                                                                                                                                                                                                                                     | Custom-element and slides actions still depend on V2-G1 and V4-S1.                                                                |
| L7    | The 11 Python sharing and static-export tests passed, including saved PNG output in `nbconvert`. The real Python client again required consent in signed staging and its published chart was removed.                                                                                                                       | Test public Python publishing and the hosted MCP preview URL. Colab still needs a signed-in runtime.                              |
| L8    | The packaged allowlisted CSV test passed.                                                                                                                                                                                                                                                                                   | Wait for embed demand. Parquet, preview refresh and public polling remain off.                                                    |
| L9    | The two-origin smoke again matched the displayed counts to the private UTC totals.                                                                                                                                                                                                                                          | Verify logging and counters on the chosen host.                                                                                   |

The [sharing handoff](../../deploy/sharing/README.md#public-staging-handoff) now separates the full
static docs rollout from hosted publication. The full docs publisher can stage the complete
upload without credentials, and adds a `noindex` header when targeting a preview branch.
The full build produced 24,690 files. The Pages upload now has 19,573 files by mapping 5,117
lean VitePress URLs to the full page chunks. Wrangler served the staged viewer, playground,
API reference and Markdown locally. Chromium verified hydration and client-side navigation.
Only the sharing-only preview branch was uploaded.

All 9,611 workspace tests passed. The coverage job still failed unchanged runtime thresholds
for `chart.ts`, description, failure handling, and the lazy spike paths. The green workspace
test count is not a coverage pass.

The follow-up added regression tests for those paths and passed full coverage with **9,621 tests**,
without changing thresholds. Built CLI, Python and MCP links opened the same figure on the new
HTTPS preview. MCP also delivered a real PNG. A browser loaded the Parquet engine from its same-origin
gzip archive, verified byte-for-byte after decompression (**8,730,849** stored bytes instead of
**39,362,651**). The publisher leaves local schema-capture fixtures out of the upload and rejects
any public file over 25 MiB before attempting to deploy.

The large engine also had a second import in the Parquet gallery demo. Both docs consumers now
use the archive. A small production VitePress build emitted only the compressed engine and the
signed Parquet extension, and Chromium rendered the 16,000-point demo. The new deployment
rehearsal checks both that example and a local Parquet file open on a served site. Both checks
passed in dev, staged Pages, and the full HTTPS preview, including successful same-origin responses
for the engine and extension and no request for the unpacked engine. A missing thumbnail for the
live-only Parquet example was fixed in source and the full data-formats page now passes the
development render check. The preview snapshot predates that thumbnail fix.

The [full docs HTTPS preview](https://61f387cb.holochart-docs.pages.dev/holochart/v/) deployed
on `v4-l-full-docs-stage`, with `noindex` and no public writing. The staged upload had **18,649
files** including Pages metadata, rewrote 5,117 lean routes to the full page chunks, and its
largest file was **12,814,759 bytes**. The earlier sharing-only preview remains up. The canonical
viewer still returns 404 and no production route or bindings were changed.

Eight browser checks passed on the full HTTPS preview, covering the two Parquet paths, PNG and SVG
downloads, four real gallery round-trips and the no-upload playground handoff. Chromium, Firefox
and Linux WebKit restored the **33,885- and 62,366-byte** private-link fixtures there. The
**80,834-byte** fixture was refused. The browser check now omits private fragments from error
causes as well as the visible diagnostic. Native Safari and messaging clients are still unverified.

The signed loopback publish service also passed while fetching docs assets from that full HTTPS
preview. The third-party iframe first drew in **603–915 ms** across three widths with zero axe
WCAG A/AA violations. Both fallback modes displayed the PNG. Duplicate publication left the
original unchanged, all six routes returned 410 after deletion and restart, and the dashboard
matched the stored UTC counts. The real Python client verified consent, preview and deletion.
This did not expose public publishing or measure a production render host.

The final packaged size recheck passed all 78 enforced limits and reported 15 other entries.
Classic 2D is **712,008 / 712,500 bytes** and full ESM is **520,719 / 531,560 bytes**. No budget
changed. The 11 Python share/export checks passed again, including the saved-notebook PNG and
`nbconvert` output.

#### Slide handoff verification

The older full HTTPS preview still serves the private viewer, but predates the PowerPoint
writer. The current static check reports a 404 for that asset, and the canonical viewer still
returns 404. The full docs publisher now refuses to stage or upload an older build missing a
required viewer asset, even with `--skip-build`. A rebuilt sharing-only Pages fixture passed
the static checks and five Chromium tests, including private-link restores and PNG, SVG and
PowerPoint downloads through its isolated frame. The packaged Share menu also passed the
browser clipboard checks listed under V4-S1. The custom-element snippet still depends on V2-G1.
All 80 enforced size checks passed, including **712,350 / 712,500 bytes** for classic 2D and
**520,818 / 531,560 bytes** for the full ESM working-room check. A fresh installed Python wheel
passed all 13 sharing and export checks, including saved PNGs rendered by `nbconvert`. No
production deployment was made.

The signed two-origin smoke also passed against the new fixture. It verified immutable
publication and deletion (`410` with `no-store` on all six routes), rich oEmbed and a matching
preview, both static embed fallbacks, daily counts matching the private store, and explicit
Python consent followed by deletion. Three fresh third-party iframes drew in **596–678 ms**
with zero axe WCAG A/AA violations. These remain loopback measurements. A durable staging host,
its logging configuration, external unfurl screenshots, and a production first-draw budget
are still open.

The fresh **full docs** candidate staged locally with **18,654 files**, including the current
PowerPoint writer. Wrangler served the artifact and passed the static preflight, including
preview `noindex`, opaque-frame asset headers and upload refusal. All **12** shared-viewer and
playground browser checks passed against it, including four gallery restores. The older HTTPS
preview was not replaced. The L8 browser check separately verified that an allowlisted CSV
updates a chart without turning on public polling.

---

## Track F: drop a file, get charts

The first entry point that needs no code. It also shows scale better than any benchmark: someone
drops in a file with millions of rows and it works.

| ID    | Item                                                | Pri | Size | Needs               |
| ----- | --------------------------------------------------- | --- | ---- | ------------------- |
| V4-F1 | Open a file in the browser: CSV, TSV, JSON, Parquet | P1  | M    | V3-S3               |
| V4-F2 | Suggested charts from the columns                   | P1  | M    | V4-F1               |
| V4-F3 | From a suggestion to code, a link or an embed       | P1  | S    | V4-F2, V4-L1        |
| V4-F4 | Paste a table from a spreadsheet                    | P1  | S    | V4-F1               |
| V4-F5 | Millions of rows without freezing                   | P1  | L    | V4-F1, V3-S1, V3-S3 |

### V4-F1 — Open a file in the browser: CSV, TSV, JSON, Parquet · P1 · M · 🟡 Offline reload verified locally (2026-12-13)

Evidence: V3-S3 added Arrow datasets and a DuckDB-Wasm example. This track exposes those paths
through the docs app, with no new dependencies in the published chart bundles.

- [x] `/open/` accepts drops, file picks and CORS-readable URLs. CSV and TSV use Express's parser
      in a worker, JSON accepts record arrays, and Arrow IPC uses a lazy Arrow worker. Parquet uses
      a lazy DuckDB-Wasm worker with the official signed extension served from the docs origin.
- [x] A column panel shows inferred type, missing values, range and distinct count, with a type
      override. Distinct counts have a cap. Parquet statistics are explicitly sample estimates.
- [x] Opening a file or pasting cells never uploads the data. The page explains the difference
      between a local source and choosing to fetch a URL.
- [x] Verify offline reload after opening the required file types online once. The Open Data
      service worker caches the page, its own assets and the readers those file types load.
- [ ] Excel files only if a small, permissively licensed reader exists; otherwise paste (V4-F4)
      covers spreadsheets.

Acceptance: a 1 GB Parquet file opens with no network traffic beyond the page's own assets,
checked in the browser's network panel.

**2026-12-07 progress.** A 1.20 GB Parquet fixture with 50M rows opened in Chromium with no
third-party browser requests. Browser tests cover CSV, dropped JSON, Arrow IPC, Parquet and a
CORS-enabled CSV URL. `/open/` is linked from the docs navigation and playground.

**Offline reload (2026-12-13).** The previous production page returned
`ERR_INTERNET_DISCONNECTED` on offline reload. Chromium now reloads the production page from
its service worker after clearing the regular HTTP cache. After warming the readers online,
it reopened CSV, TSV, JSON, Arrow IPC and Parquet files offline. The CSV, Arrow and DuckDB
workers are served inside the Open Data scope so their scripts and Parquet's signed extension
are available from the cache. The read data is supplied again after reload. The browser check
also verified that a same-origin file URL stayed outside the cache, even when its path
resembled a versioned site asset. All 12 Chromium Open Data checks passed against the scoped
production build. WebKit reloaded the production page and reopened CSV with the origin
disconnected. `pnpm verify` and 29 Open Data unit tests passed.

### V4-F2 — Suggested charts from the columns · P1 · M · ✅ Ranking reviewed locally (2026-12-13)

- [x] Ordered rules suggest line, scatter or density, bar, box, histogram, geographic scatter,
      3D scatter, and treemap. Suggestions are Express calls, and the chosen chart supports edits
      to its axes, color and facets where the trace supports them.
- [x] The first four suggestions get lazy, live thumbnails using the shared renderer.
- [x] The rule suite records and checks the first recommendation in 20 representative fixtures.
- [x] Review the ranking against a broader set of real Express and Plotly Express datasets.

Acceptance: for each of 20 sample datasets, a reviewed list records that the first suggestion is
a sensible chart.

**Ranking review (2026-12-13).** Ran 10 built-in `plotly.express.data` tables from Plotly.py
7.2.0 through the CSV reader and 10 tables from `examples/demos` through the JSON reader. The
Dallas weather table pairs the daily dates and measurements. The SPY and QQQ table contains the
two daily return columns used in the gallery's Express example. Every suggested recipe in the
review produced at least one Express trace.

The updated rules promote valid geographic pairs with a shared name prefix, yearly series with
at most one record per year, and small tables keyed by a category in the first column. This
changed the first choice for Carshare, wide medals, airline regions, House seat history and
OpenRouter categories. The Gapminder recommendation keeps each country observation separate.

| Dataset                       |   Rows | First suggestion and what it shows                                |
| ----------------------------- | -----: | ----------------------------------------------------------------- |
| Plotly Carshare               |    249 | Map of car-share zone centroids                                   |
| Plotly Election               |     58 | Scatter of Coderre and Bergeron vote counts by district           |
| Plotly Experiment             |    100 | Scatter comparing the first two experimental measurements         |
| Plotly Gapminder              |  1,704 | Scatter showing the spread of life expectancy at each survey year |
| Plotly Iris                   |    150 | Scatter comparing sepal length and width                          |
| Plotly Medals, long           |      9 | Bar comparing total medals by country                             |
| Plotly Medals, wide           |      3 | Bar comparing gold medals by country                              |
| Plotly Stocks                 |    105 | Line showing the normalized GOOG price over time                  |
| Plotly Tips                   |    244 | Scatter comparing the total bill and tip                          |
| Plotly Wind                   |    128 | Bar comparing total frequency by wind direction                   |
| Gallery Airport Hubs          |     24 | Map of airport locations                                          |
| Gallery Airline Regions       |      6 | Bar comparing traffic share by region                             |
| Gallery Chemical Elements     |    118 | Scatter comparing atomic number and mass                          |
| Gallery US States             |     50 | Scatter comparing population and House seats                      |
| Gallery House Seat History    |     15 | Line showing Democratic House seats by election year              |
| Gallery OpenRouter Usage      |     53 | Line showing weekly token volume                                  |
| Gallery OpenRouter Categories |     29 | Bar comparing token share by category                             |
| Gallery Holochart Packages    |     22 | Bar comparing module counts by package                            |
| Gallery Dallas Weather        | 31,837 | Line showing daily high temperatures over time                    |
| Gallery SPY and QQQ Returns   |  1,253 | Scatter comparing the two funds' daily returns                    |

`pnpm verify` passed. Chromium confirmed the selected chart and exported data for Carshare,
wide medals and House seat history against the scoped production build. The four focused
Open Data browser regressions passed for CSV and fragment links, spreadsheet paste, type
corrections and whole-file totals.

### V4-F3 — From a suggestion to code, a link or an embed · P1 · S · 🟡 Snippet checks verified locally (2026-12-13)

- [x] Copy figure JSON, JavaScript Express code, or Plotly Express Python. Code includes just the
      columns and rows used by the chart. Density uses the Holochart widget for the extra marker
      option, which Plotly does not accept directly.
- [x] Create a private fragment link or copy its iframe embed. Oversized links explain the limit
      without emitting a broken URL. The UI explains that the link includes the displayed data.
- [x] Copy a PNG for slides or download PNG or SVG.
- [ ] Publish via Track L once its upload service is available.
- [x] The Python notebook workflow executes generated Python and typechecks generated JavaScript.

Acceptance: copied Python reproduces the chart in Jupyter, and a copied link opens it.

**2026-12-07 progress.** Headless Chromium opened the copied link in the shared viewer and
downloaded the chart as PNG. Representative line and density snippets typechecked as JavaScript
and executed through Plotly Express locally. The snippet and Jupyter-host checks are not in CI yet.

**Generated code (2026-12-13).** The notebook workflow now generates 11 cases covering every
chart recipe, density, facets and whole-file totals. Node 22 typechecked the exact JavaScript
against the built declarations. The pinned Python 3.14 notebook environment used a locally built
wheel and a fresh kernel. Every exact snippet emitted one widget with the expected trace data.
Chromium also ran the line, density and geographic scatter snippets in JupyterLab 4.6.4. Each
drew a canvas without errors. The GitHub run and Track L publication remain pending.

### V4-F4 — Paste a table from a spreadsheet · P1 · S

- [x] Paste tab-separated text or spreadsheet HTML into `/open/` and get a table and suggestions.
      HTML cells are read from an inert template, without inserting clipboard markup in the page.

Acceptance: a range pasted from Google Sheets becomes a chart in one step.

**2026-12-07 progress.** The Chromium clipboard fixture passed with spreadsheet-style HTML,
including an embedded remote image that was never requested. A live Google Sheets session was
not part of the check.

### V4-F5 — Millions of rows without freezing · P1 · L

- [x] CSV/TSV stream through a profiling worker that keeps bounded state. Parquet slices the local
      file through DuckDB, and Arrow IPC is read in record batches. The page transfers only a
      bounded sample to the chart and labels the sample size. Large scatter suggestions use GPU
      density on those displayed rows.
- [x] Repeatable time-to-suggestion and drag measurements in `tools/bench/src/open-data.ts`.
- [x] Full file is the default for category bars, histograms and density suggestions. Category
      bars switch between sums and row counts. Histograms and density count into fixed bins.
      CSV, TSV, JSON and Arrow rescan in a worker. DuckDB projects the requested Parquet columns
      and returns only the aggregate. The chart reports the number of source rows included and
      exports the same aggregate, not the preview. Sample preview remains available separately.
- [ ] Repeat the benchmark on the reference machines.

Acceptance: a 5M-row CSV and a 50M-row Parquet file, each with time to first suggestion and pan
fps recorded on the benchmark machines.

**2026-12-07 progress.** One local Chromium run on a Radeon RX 9070 XT, with a 6,000-row chart in
both cases. The 5M-row CSV (58.1 MB) suggested its first chart in **2.76 s**, drew in **4.38 s**,
and panned at **60 fps**. The 50M-row Parquet file (1.20 GB) suggested its first chart in
**7.18 s**, drew in **8.33 s**, and panned at **60 fps**. No third-party browser requests occurred.
These measure sampled previews, not pan performance with every source row plotted.

**Full-file rerun, 2026-12-07.** The same fixtures and local Radeon RX 9070 XT, with visible
chart movement checked after a drag. Each density chart counted every row into at most an
80 × 80 grid. Neither caused third-party browser requests.

| Fixture                  | First suggestion | Full-file aggregation | First full chart |      Pan |
| ------------------------ | ---------------: | --------------------: | ---------------: | -------: |
| 5M-row CSV, 58.1 MB      |           3.56 s |                2.58 s |           7.96 s | 60.0 fps |
| 50M-row Parquet, 1.20 GB |           8.57 s |               73.47 s |          82.18 s | 60.0 fps |

The 50M aggregation still takes over a minute in the Wasm worker. The short time to suggestions
does not mean the full chart is ready. The user can choose Sample preview while waiting. Repeat
on the reference machines before publishing cross-device performance claims.

---

## Track T: themes

A chart that clashes with the page it sits in looks broken, and a screenshot of it travels
further than the chart. Themes are part of sharing.

| ID    | Item                                                 | Pri | Size | Needs        |
| ----- | ---------------------------------------------------- | --- | ---- | ------------ |
| V4-T1 | Follow the host's light or dark mode                 | P0  | M    | V2-F6        |
| V4-T2 | Take the host's palette and fonts                    | P1  | M    | V4-T1        |
| V4-T3 | More themes, and a theme gallery                     | P1  | M    | V2-F6        |
| V4-T4 | A theme from a brand                                 | P1  | M    | V2-F6        |
| V4-T5 | Shared charts keep their theme, or follow the page's | P0  | S    | V4-L1, V4-T1 |

### V4-T1 — Follow the host's light or dark mode · P0 · M

Evidence: the default look is dark (ADR-021); nothing reads the host's theme in any notebook or
data app; V2-F6's `template: 'auto'` follows `prefers-color-scheme` only.

- [ ] Detect light or dark per host: JupyterLab and Notebook 7 (`data-jp-theme-light` on the
      body), VS Code notebooks (`vscode-dark` or `vscode-light` on the body), Colab, marimo,
      Streamlit (`theme.base` in its render message), Dash and Panel (the page's colour scheme,
      or Panel's theme). These selectors are from general knowledge; confirm each one.
- [x] Python: `theme="auto"` on `HolochartWidget`, `st_holochart`, the Dash component and the
      Panel pane, and `holochart.set_theme("auto")` for every chart. Defaults as in decision 7.
- [x] Switching the host's theme restyles open charts without redrawing their data.

Acceptance: a dated light and dark screenshot pair for each host on the environments page.
The environments page records pairs for JupyterLab 4.6.7, Notebook 7.6.6 and Streamlit 1.68.0.
The Chromium bridge test verifies the live switch retains the same chart, canvas, zoom and
appended binary column.

**Local app themes (2026-12-13).** Dash 4.5.2 switched the chart from light to dark and back
on the same canvas. Panel 1.9.4 and marimo 0.26.1 each followed their configured host themes
with the opposite Chromium color preference. The replay exposed dim chart labels in marimo's
dark mode. The widget now reads the host's chart background and foreground tokens, and Chromium
verified bright labels on the marimo paper. The [environments page](../../apps/docs/python/environments.md#host-theme-checks)
has all six screenshots. Six notebook browser checks and 53 Python tests passed, with three
Python tests skipped.

**VS Code theme (2026-12-13).** A Linux VS Code 1.149.0 window ran the notebook in a local
Python kernel. Switching from Light Modern to Dark Modern updated the existing chart canvas.
Both screenshots are in the environments guide. The signed-in Colab theme pair remains open.

### V4-T2 — Take the host's palette and fonts · P1 · M

- [x] Streamlit: replace the `#000001`–`#000040` placeholders with Streamlit's theme colours,
      category, sequential and diverging, as `st.plotly_chart` does, from the theme in the render
      message. This replaces today's fallback to plotly.py's template.
- [x] JupyterLab and VS Code: read the host's CSS custom properties for background, text, grid
      and font (`--jp-*`, `--vscode-*`). Keep the template's data colours unless the host defines
      a palette.
- [ ] Panel and Bokeh themes, and Dash Bootstrap themes: background and font.

Acceptance: in a themed Streamlit app, a Holochart chart and an `st.plotly_chart` chart of the
same figure use the same colours. The real Streamlit 1.68 run matched categorical colors and
paper in both modes. Sequential and diverging replacements are covered by the bridge test.
An exact GPU font face still needs a registered font file.

### V4-T3 — More themes, and a theme gallery · P1 · M

- [x] A gallery page that applies every built-in theme to the same six charts, light and dark
      side by side, with each theme's contrast results.
- [x] New themes, each as a light and dark pair: editorial (for reports and blogs), print
      (readable in greyscale; pairs with V3-D3's `print` preset), slide (large type for 16:9),
      terminal (from the docs demos' ASCII look, `apps/docs/.vitepress/theme/ascii.css`), and a
      colour-blind-safe pair that is not high contrast.
- [x] Palettes only from openly licensed sources (Okabe–Ito, Paul Tol, the viridis family).
- [x] A table mapping plotly.py template names and matplotlib style names to Holochart themes.

Acceptance: the gallery page is live and every new theme passes the contrast tests
(`packages/themes/src/contrast.test.ts`). Both the gallery and the builder
are verified in local VitePress. Deployment is separate.

### V4-T4 — A theme from a brand · P1 · M

- [x] A theme builder page: pick one to three brand colours, a font (web-font URL) and a
      background; get a contrast-checked categorical palette, sequential and diverging scales,
      in light and dark.
- [x] Export it as `defineTheme` code (V2-F6), a Python template dict, and CSS custom properties.
- [x] The theme itself can be shared as a link (V4-L1 payload with a theme and no figure).

Acceptance: a generated theme passes V2-F6's contrast helper and renders the six gallery charts.

### V4-T5 — Shared charts keep their theme, or follow the page's · P0 · S

- [x] The payload records the theme name or the inline template.
- [x] Embeds take `?theme=auto|light|dark|<name>`; the default keeps the author's theme.
- [x] Preview images (V4-R2) use the author's theme.

Acceptance: an embed with `?theme=auto` on a dark page renders dark, and on a light page light.
The viewer follows same-origin CSS changes and accepts an explicit color-scheme hint from a
cross-origin embedder. If the browser does not expose the parent scheme and no hint is sent,
it follows browser preference. The preview keeps the author's original template.

---

## Track S: slides and documents

Where many charts end up. Today there is no path into the tools people present from.

| ID    | Item                                          | Pri | Size | Needs        |
| ----- | --------------------------------------------- | --- | ---- | ------------ |
| V4-S1 | Copy a chart for a slide                      | P0  | S    | V2-D5        |
| V4-S2 | PowerPoint export with the chart as a picture | P1  | M    | V2-D1        |
| V4-S3 | Editable PowerPoint charts for simple types   | P2  | L    | V4-S2        |
| V4-S4 | Google Slides beyond import and paste         | P2  | M    | V4-S2        |
| V4-S5 | Slide-sized presets                           | P1  | S    | V3-D3, V4-T3 |
| V4-S6 | Charts in decks that link back and update     | P2  | M    | V4-L3, V4-R1 |

### V4-S1 — Copy a chart for a slide · P0 · S

The existing image exporters supply the two representations. This does not depend on hosted
sharing or upload the chart.

- [x] "Copy for slides" puts a PNG at twice the slide size and, when supported, an SVG in the
      same clipboard item. The modebar Share dialog, gallery, playground, shared viewer and Open
      Data use the same 1920 × 1080 sizing. A denied combined write offers a new PNG-only click.
- [ ] Check pasting into PowerPoint (Windows and macOS), Keynote, Google Slides, Word and Google
      Docs, and record what each keeps (vector or picture). Which apps accept a pasted SVG is
      general knowledge to confirm.

Acceptance: a dated table of paste results per app on the export guide.

**2026-12-08 verification.** Chromium read one native item with a 3840 × 2160 PNG and a
1920 × 1080 SVG containing the chart title, then read just the 2× PNG after retrying a rejected
dual-format write. Unit tests also cover browsers with no SVG support and confirm that the write
starts before rendering. Browser tests passed on the gallery, Open Data, and the playground served
from the production-mode Pages artifact. The opaque frame renders only and the top-level page
owns the clipboard permission. All 78 size limits still pass, including the on-demand Share
companion at **22,941 / 23,000 bytes** and the unchanged **712,008-byte** classic entry.
The first V4-L6 slide action is in place. The receiving-app paste matrix in the
[export guide](../../apps/docs/guides/export.md#copy-for-slides) is still open.

**Google Slides receiving check, Dec 8, 2026.** Chrome 157 on Linux sent the original SVG and
PNG produced by Copy for slides through the browser automation clipboard to a private test deck.
The combined item pasted as one picture. Exporting that slide back to PPTX yielded one 2048 × 1152
PNG without an SVG part. PNG alone pasted and SVG alone did not produce an image. This checks
the Slides receiver through a clipboard bridge, not direct system clipboard transfer between
apps.

**Google Docs receiving check, Dec 8, 2026.** The same Chrome 157 clipboard bridge delivered
Holochart's two representations to the Docs editor. The combined paste appeared as one inline
picture and exported to DOCX with a single 2048 × 1152 PNG and no vector part. PNG-only added a
second picture. SVG-only added none. Native PowerPoint, Keynote, and Word paste still need checks.

**Browser clipboard follow-up.** Playwright Firefox on Linux accepted the native write as one
3840 × 2160 PNG and did not fetch the SVG exporter. Linux Playwright WebKit accepted one item with
both PNG and SVG. The tests exercise the packaged Share menu and wait for the browser's real
clipboard write, without treating either result as system clipboard readback or receiving-app paste.

**Desktop handoff.** An offline kit includes the built Share menu, a synthetic chart, separate
SVG-only and PNG-only diagnostics, and a two-slide import fixture with alt text and notes.
Chromium read back all three clipboard cases without a network request outside loopback. The
kit is ready for the remaining native PowerPoint, Keynote, and Word checks. Those results are
still open.

### V4-S2 — PowerPoint export with the chart as a picture · P1 · M

- [x] `toImage({ format: 'pptx' })` and `holochart export --format pptx`: one slide per chart, the
      chart as SVG with a PNG fallback, alt text from `describe()` (shares V3-Y3), the title from
      `layout.title`, speaker notes with the summary and the shared link if there is one.
- [x] Several charts into one deck, from JavaScript and from Python (`holochart.to_pptx(figs)`,
      through V2-H3's static path).
- [x] A small writer loaded lazily, outside the main bundle. Compare writing the XML directly
      with an existing MIT library before choosing.

Acceptance: the file opens without a repair prompt in PowerPoint, Keynote, LibreOffice Impress
and Google Slides' import.

**2026-12-08 verification.** A two-slide export opened without repair in LibreOffice Impress.
Both slides rendered with intact axis titles, and Impress retained speaker notes and the supplied
link. The package tests verify the SVG and PNG representations, chart alt text, and slide and notes
relationships. A raster-only copy also rendered in Impress. The full built-package browser suite
passed 74 tests, Python export passed 10, and all 80 enforced bundle budgets passed. The optional
PowerPoint writer is 8.29 kB gzipped against a 10 kB limit. PowerPoint and Keynote import still
need their own checks.

The existing MIT [PptxGenJS image API](https://gitbrent.github.io/PptxGenJS/docs/api-images.html)
also supports SVG and alt text. The narrow OOXML writer uses the existing `fflate` dependency and
embeds both representations from Holochart's renderers without a general slide-authoring library.

**Receiving-app follow-up.** The sample's PresentationML, theme, content types, and
relationships validated against the official
[ECMA-376 Part 4 Transitional and Part 2 packaging schemas](https://ecma-international.org/publications-and-standards/standards/ecma-376/).
Schema validation complements the Impress open and does not replace the remaining importer checks.

On Dec 8, 2026, the same synthetic deck imported as a native Google Slides presentation. The
editor drew both slides with intact labels. Slides returned one chart image and one editable title
per slide, picture descriptions on both, and the original speaker notes including the sample link.
This verifies Google Slides import, not clipboard paste or vector fidelity.

PowerPoint download is available through the same slide settings in Share, the gallery, the
playground, the shared viewer, and Open Data. The viewer leaves the private fragment out of the
deck and keeps rendering in its isolated frame. Chromium verified the actual downloads on all
five surfaces, including 4:3 from the classic Share menu and playground, a widescreen gallery deck,
and a chart made from a local CSV with no upload. Opening Share does not fetch the PowerPoint
writer. The static deployment check now requires the writer and SVG assets with the headers the
isolated frame needs. All 75 packaged browser checks and 80 enforced size limits passed, with no
budget increases.

**Tarball verification, Dec 8, 2026.** The pack-and-install suite now checks PowerPoint export
through the installed CLI and classic Share menu, and compiles a multi-figure call against the
published types under both Node and bundler resolution. The CLI exported a 4:3 deck with two
slides, paired SVG and PNG, and the supplied speaker-notes link. Opening the installed Share menu
did not request the writer until the download action. All 12 package tests passed. All 18 local
tarballs passed `publint` and Are the Types Wrong's supported resolutions. A clean npm consumer
loaded the Node export and MCP entry points. Its installed CLI rendered the same 4:3 fixture, and
LibreOffice Impress opened and drew both slides. These are local checks, not approval or publishing.

### V4-S3 — Editable PowerPoint charts for simple types · P2 · L

Start when V4-S2 is used and people ask to edit the charts.

- [ ] Bar, line, scatter, pie and area written as PowerPoint chart parts with their data
      embedded, so they can be edited in PowerPoint. Every other type falls back to a picture.
- [ ] A report of what did not carry over (styles, annotations), as V2-E2 does for Plotly
      imports.

Acceptance: an exported bar chart can be edited in PowerPoint, and its data opened.

### V4-S4 — Google Slides beyond import and paste · P2 · M

- [ ] A Google Slides add-on or API integration that inserts a chart from a link. It needs a
      verified Google OAuth app, which is ongoing work for the owner; start only if V4-S1 and
      V4-S2 are not enough.

Acceptance: a chart link inserted into a Google Slides deck from inside Slides.

### V4-S5 — Slide-sized presets · P1 · S

- [x] Export sizes for 16:9 (1920 × 1080) and 4:3 (1440 × 1080), with 24 px and 32 px base
      font choices for projection.
- [x] The `slide` theme (V4-T3) and V3-D3's `presentation` preset chosen together from the export
      dialog and the Share menu. Both downloads and clipboard images use the selected settings.

Acceptance: a gallery chart exported at slide size is readable from the back of a room, judged
from a screenshot at projector resolution.

**2026-12-08 verification.** Rendered and inspected the gallery grouped-bar export at 1920 × 1080
and the staged playground export at 1440 × 1080. The 32 px setting kept the tick and legend labels
readable at native resolution, and the 4:3 output kept its title separate from the plot. This was a
screenshot review, not a room or projector test. The classic Share menu also read back both
clipboard representations of the 4:3 slide. Flat charts kept the presentation defaults without
requesting the 3D-effects loader. The standalone export controls load only when Share opens and
remain available in the offline widget. All 79 enforced bundle limits pass, with the 2D classic
script at **712,204 / 712,500 bytes** and Share at **22,924 / 23,000 bytes**.

**Export default clarified.** The classic Share menu and docs export dialog now distinguish
**Current chart** for PNG and SVG downloads from PowerPoint's default 16:9 slide. Chromium
verified that SVG kept the live size and paper color and that both default 16:9 and chosen 4:3
PowerPoint downloads used their stated slide sizes. The change passed all 80 bundle limits.

### V4-S6 — Charts in decks that link back and update · P2 · M

- [x] Pictures in exported decks link to the chart's published link (V4-L3).
- [x] A script, and a CLI command, that re-renders every linked chart in a deck from its link
      (V4-R1).

Acceptance: a deck refreshed after its charts were republished shows the new charts.

**2026-12-08 local verification.** A PPTX downloaded from the signed two-origin stage links
its picture to the public `/c/<id>` URL, not the embed origin. Running a figure again in the
playground clears that link from the next download. The picture remains embedded for offline
use. A CLI-generated deck's hyperlink passed the PresentationML and packaging schema checks,
and LibreOffice Impress retained it as a clickable annotation in PDF export. All 80 size limits
passed, with the optional writer at 8.48 kB gzipped. Nothing was deployed.

**Refresh verified in staging, Dec 8, 2026.** `holochart refresh` and the `refreshDeck` Node API
fetch linked public figure records and render updated SVG and PNG pictures locally. An explicit
old-to-new URL map handles immutable publications. In the signed stage, republishing left the old
record intact, and refreshing its deck changed the picture, alt text, notes, and link to the new
release without replacing the slide title or layout. Refresh does not guess a successor when a
map is missing. Hosted rendering and any automatic latest-version resolution remain separate work.
The exact `0.1.0-alpha.1` installed CLI refreshed two independently republished figures on
slides 1 and 3 of a 4:3 deck, preserving 32 px projection text and updating the links, notes,
SVGs, and PNGs. Slide 2, its notes, and its media were byte-identical. LibreOffice Impress opened
both decks and rendered different chart pixels on slides 1 and 3, but no pixel change on slide 2.

**Projection settings survive refresh.** Newly exported linked pictures retain their slide
preset and projection text size. In signed staging and from the installed CLI, a 4:3 deck
refreshed to a new chart revision with 32 px labels still in the SVG. LibreOffice Impress
opened and drew the refreshed chart. `--projection` deliberately overrides the saved size.
Older decks still use the deck aspect and standard text if no settings were saved. All 80 bundle
budgets passed, including the optional PowerPoint writer at **8.57 / 10 kB** gzipped.

**Editor save verified.** After LibreOffice Impress saved a deck with styled speaker notes,
refresh updated the generated chart summary and URL across multiple text runs. It preserved
the authored paragraph even though that paragraph began with the old summary. The refreshed
deck opened in Impress with the original title, 32 px projector labels, and the other slide intact.

**Raster-only editor save verified.** An Impress round trip through legacy `.ppt` dropped the
SVG but kept the PNG and picture link. Refresh now uses the retained PNG dimensions when vector
metadata is unavailable, restores both image formats, and keeps the picture geometry and the
other slide unchanged. Impress rendered the refreshed chart identically with a transparent PNG
fallback, confirming that it used the restored SVG. The CLI cannot recover a dropped picture link.

**Release packaging.** The clean npm consumer check now runs the installed `refreshDeck` API
and `holochart refresh` command when the candidate advertises them. An unlinked deck exercises
the installed parser and lazy module without Chromium. The local rehearsal passed with all
18 current tarballs and rejected a disposable copy missing the refresh module. Linked rendering
remains covered separately by the installed-package browser suite.
That suite now rejects missing or wrong-version archives when `HOLOCHART_PACKS` is supplied,
instead of silently repacking the checkout. The wrong-version run failed before installing, and
the matching run passed all three Node checks with the 18 checksum-verified alpha archives.
The release-plan linter and clean npm consumer now also check the archive SHA-256s from
Changesets before using any package. Both rejected a one-byte change to the exported archive
under the original filename, and the clean consumer passed on the unmodified 18 archives.

The open alpha version PR's Dec 8 head (`e70ab1a`) predates the export package. It is not the
candidate verified above and its approval would not ship Track S's deck CLI.

**Versioned rehearsal.** In a disposable snapshot of the integrated workspace, Changesets put
the slide notes in both the chart and export changelogs and built 18 coordinated
`0.1.0-alpha.1` tarballs tagged `alpha`. The exact archives passed `publint`, Are the Types Wrong,
clean npm installation, the installed refresh parser/CLI check, and four installed Node and
PowerPoint browser checks. All 80 size budgets passed on that build as well. The source PR's
required GitHub checks are still not green. The read-only OIDC check found that npm still needs
first-publish setup for `@mk7s/holochart-export` and `@mk7s/holochart-mcp`. No branch was pushed
and no package was published.

**GitHub checks.** The old version PR's CI and notebook runs report `action_required` against
head `e70ab1a`, with no check runs attached. That is GitHub's workflow approval step, separate
from the npm environment approval. The release runbook now explains how to start CI for a fresh
version PR without changing its commit. The local candidate passed all 75 browser-bundle tests,
the tooling typecheck, ESLint, config-schema lint and formatting. The sharing check's error path
continues to redact private fragments from both the message and the recorded error chain.
The clean coverage replay passed **9,642 tests** with two skipped. The full workspace typecheck
and sandbox build still fail on the Small World demo's sibling `@mk7s/hologpu` link, which a clean
checkout cannot resolve. Resolving whether that demo is local-only or ships with a portable
dependency is separate from the GitHub workflow and npm approvals.

---

## Track R: a hosted render service

A URL that turns a figure into an image, for every place a chart cannot run: chat unfurls, email,
bots, READMEs, agents without a browser. It is also the one part of this plan that could pay for
the hosting.

| ID    | Item                                       | Pri | Size | Needs                 |
| ----- | ------------------------------------------ | --- | ---- | --------------------- |
| V4-R1 | Hosted render endpoint                     | P0  | L    | V2-D3, V3-AG12, V4-R5 |
| V4-R2 | Preview images for links and embeds        | P0  | M    | V4-R1, V4-L3          |
| V4-R3 | Image URLs for email, bots and READMEs     | P1  | S    | V4-R1                 |
| V4-R4 | Self-hosting: a container and its docs     | P1  | S    | V2-D3                 |
| V4-R5 | Cost, limits, policies and a funding model | P0  | S    |                       |

### V4-R1 — Hosted render endpoint · P0 · L

Evidence: `@mk7s/holochart-export` renders PNG, JPEG, WebP, SVG and PDF through headless
Chromium, and the CLI exists (`packages/export/src/cli.ts`); the container image is open (V2-D3).

- [ ] `POST /render` with figure JSON and format, size, scale and theme; `GET /render/<id>.<ext>`
      for published charts.
- [ ] Every figure validated with `config.untrusted` first (V3-AG12). Time and memory limits per
      render; a pool of warm browsers.
- [ ] Where it runs: compare a headless-browser service at the edge (for example Cloudflare's,
      next to the docs hosting) with a container on a small server. Measure cost per 1,000
      renders and cold-start time, and record the choice (feeds V4-R5).
- [ ] Results cached at the edge by content hash.

Acceptance: median and 95th-percentile render times and the cost per 1,000 renders are
published, and V3-AG12's fuzzed figures never take the service down.

### V4-R2 — Preview images for links and embeds · P0 · M

- [ ] Every published chart gets a 1200×630 preview image at publish time, in the author's theme,
      with the attribution mark, and with alt text from `describe()`.
- [ ] Re-rendered when a chart's data changes (V4-L8), at a capped rate.

Acceptance: a published link pasted into Slack, Discord, LinkedIn and X shows the chart as its
preview (dated check, shared with V4-L5's table).

### V4-R3 — Image URLs for email, bots and READMEs · P1 · S

- [ ] Stable image URLs for published charts, with width and format options.
- [ ] Recipes, each verified: a chart image in a GitHub README, in a GitHub Actions job summary,
      in an HTML email (PNG only, since many email clients block SVG), and a Slack bot that posts
      a daily chart.

Acceptance: each recipe on a docs page with a screenshot of the result.

### V4-R4 — Self-hosting: a container and its docs · P1 · S

- [ ] The V2-D3 container image, published, with the same API as the hosted service, so teams
      with private data never send it to the hosted one.
- [ ] One `docker run` line in the docs, with its limits and settings.

Acceptance: the container renders the same image as the hosted service for the gallery.

### V4-R5 — Cost, limits, policies and a funding model · P0 · S

Do this before V4-L3 or V4-R1 is public. Decision 9 holds the recommendation.

- [ ] Measure: cost per render (V4-R1), storage per published chart, bandwidth per embed load.
- [ ] Choose free-tier limits, whether paid keys exist and what they include, and how sponsorship
      works (GitHub Sponsors or Open Collective).
- [ ] Terms of service, a privacy policy, an abuse contact and a takedown process for published
      charts. Check what the owner's jurisdiction requires for hosting other people's content.

Acceptance: a page, linked from every hosted endpoint, stating the limits, the price (even
"free, rate-limited") and the policies.

---

## Suggested waves

**Queue review (2026-12-11).** Track L's latest staging notes and the render handoff record local
implementations. Public publication, hosted rendering and unfurl verification still need a durable
origin and V4-R5 decisions. V4-L6's custom-element embed depends on V2-G1. V4-S1's clipboard
matrix needs the named native apps. The offline reload check in V4-F1 and the broader ranking
fixtures in V4-F2 are local follow-ups, and the share handoff in V4-F3 needs publication enabled
for its final check.

**Queue update (2026-12-13).** The V2-G1 custom element and V4-L6 menus and snippets are verified
locally. Public jsDelivr verification follows the package release. V4-F1 offline reload is
verified locally, and V4-F2's broader ranking review is complete. V4-F3's generated-code
checks are wired into CI and passed locally. Publication still depends on Track L.

Up to four agents per wave, as in `backlog.md`. Items in one cell are independent. The first two
waves need no server at all.

| Wave | Items                                      | Notes                                                               |
| ---- | ------------------------------------------ | ------------------------------------------------------------------- |
| 0    | V4-L1, V4-R5, V4-T1, V4-S1                 | The payload, the money decision, host themes and the clipboard.     |
| 1    | V4-L2, V4-L6, V4-T3, V4-F1                 | Fragment links and the Share menu, all in the browser.              |
| 2    | V3-AG12, then V4-L3, V4-R1, V4-T2          | Nothing is hosted before untrusted mode exists.                     |
| 3    | V4-L4, V4-R2, V4-L5, V4-T5                 | Embeds, previews and unfurls.                                       |
| 4    | V4-F2 + V4-F3, V4-F4, V4-S2, V4-L7 + V4-L9 | No-code charts, PowerPoint, sharing from Python and the counts.     |
| 5    | V4-T4, V4-S5, V4-R3 + V4-R4, V4-F5         | Brand themes, slide presets, image recipes, self-hosting and scale. |
| P2   | V4-L8, V4-S3, V4-S4, V4-S6                 | Only when their conditions are met.                                 |

Critical path: V3-AG12 → V4-L3 → V4-R1 → V4-R2 → V4-L5, because published links, previews and
unfurls all depend on handling hostile figures safely. V4-R5 must be settled before V4-L3 and
V4-R1 go public.

## ID map: v2 and v3 items this file depends on or changes

| Item                                  | Here                       | Change                                                    |
| ------------------------------------- | -------------------------- | --------------------------------------------------------- |
| V2-I1 playground with shareable links | V4-L1, V4-L2, V4-L6        | Its URL state uses V4-L1's codec; its links join the menu |
| V2-D1 SVG export                      | V4-S1, V4-S2, V4-R3        | Prerequisite                                              |
| V2-D3 headless rendering, CLI         | V4-R1, V4-R4, V4-L7        | Its container image becomes the render service's base     |
| V2-D5 clipboard and data export       | V4-S1                      | Adds slide sizing and SVG                                 |
| V2-F6 theme tokens, automatic scheme  | V4-T1–T4                   | Prerequisite; V4-T1 extends `auto` to notebooks and apps  |
| V2-G1 `<holo-chart>` element          | V4-L6                      | One of the two embed snippets                             |
| V2-G4 script-tag variants             | V4-L4                      | The embed loads only the packages a figure uses           |
| V2-H3 static output from Python       | V4-S2                      | Path for `holochart.to_pptx`                              |
| V3-S1 level of detail, V3-S3 columnar | V4-F1, V4-F5               | Prerequisites; Track F is V3-S3's first user              |
| V3-S4 hundreds of charts              | V4-F2                      | Suggestion thumbnails                                     |
| V3-D3 presentation presets            | V4-S5, V4-T3               | Paired with the slide and print themes                    |
| V3-Y3 descriptions travel             | V4-S2, V4-R2, V4-L5        | Alt text in decks, previews and unfurls                   |
| V3-AG3, AG4, AG11 CLI and MCP         | V4-L7, V4-R1               | A share command and tool; images for chat clients         |
| V3-AG6 compact figures                | V4-L1                      | Shorter links                                             |
| V3-AG12 untrusted figures             | V4-L3, V4-L4, V4-R1, V4-L8 | P0 prerequisite for anything hosted                       |

## How this was put together, and what was not checked

One read-only pass over the tree at 41a9908 and the uncommitted changes on top of it. Nothing was
built, run or measured for this file.

- **Checked directly:** `chartToJSON` and `figureFromJSON`; that zoom and selections are
  relayouts into `layout`; the stub playground and the dev-only sandbox; the export package's
  formats and CLI commands; the docs' Cloudflare hosting and jsDelivr links; the 17 built-in
  theme names and ADR-021's dark default; Express's CSV parser and type inference; the safe
  protocol list for rich-text links; the Streamlit placeholder-template fallback; the open v2
  and v3 items this file builds on.
- **Not checked in code:** whether a 3D orbit or a `view3d` tilt is saved into `layout` (V4-L1's
  first task).
- **From general knowledge, to be confirmed by the items that name them:** which services unfurl
  links as images and which embed iframes, and the role of Iframely and Embedly (V4-L5); how long
  a URL survives in chat and email apps (V4-L2); each host's theme selectors and CSS variables
  (V4-T1, V4-T2); which apps accept a pasted SVG and PowerPoint's SVG support (V4-S1, V4-S2);
  edge headless-browser services and their pricing (V4-R1); email clients blocking SVG (V4-R3).
- **Not looked at:** demand, actual hosting costs, and the legal requirements for hosting other
  people's charts.
