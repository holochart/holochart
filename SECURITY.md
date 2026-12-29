# Security policy

## Reporting a vulnerability

Please report security problems **privately** through GitHub private vulnerability reporting:
open the repository's **Security** tab and choose **Report a vulnerability**, or go directly to
<https://github.com/holochart/holochart/security/advisories/new>.

Do not open a public issue, discussion, or pull request for a security problem.

A useful report includes:

- the affected package(s) and version, and the build you use (ESM via a bundler, or the
  script-tag IIFE build);
- a minimal figure (`{ data, layout, config }`) or code that reproduces the problem;
- the browser and OS you tested with;
- the impact you expect (for example script execution, navigation to an unexpected URL, or a
  denial of service).

## Supported versions

Holochart is pre-1.0. Only the newest minor release line receives fixes (see the
[versioning policy](docs/release/versioning.md)); a fix ships as a patch release on that line.

| Version             | Supported |
| ------------------- | --------- |
| 0.x, latest minor   | Yes       |
| 0.x, earlier minors | No        |

## CI and release checks

GitHub Actions and the browser-test image are pinned to immutable revisions. CodeQL checks
JavaScript, TypeScript, and Python. Dependency review checks PRs for new high or critical
dependency advisories. Maintainers should enable the repository's dependency graph before
requiring that check. [GitHub dependency review setup](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/manage-your-dependency-security/configure-dependency-review-action)

Python CI and the PyPI release build install dependencies from hash-locked snapshots.
The build uses the verified backend already in the environment rather than resolving new
build dependencies. [Python CI locks](packages/holochart-py/ci/README.md)

The Scorecard workflow sends its results to the repository's GitHub code scanning view without
publishing them to the external Scorecard service. Each GitHub release attaches the CycloneDX
SBOM for its npm packages. [Release process](docs/release/releasing.md)

## What to expect

- **Acknowledgement** within about 3 business days.
- **Initial assessment** (whether we can reproduce it, and how severe it is) within about 7 days.
- **Coordinated disclosure:** we develop the fix privately, release it, and then publish a GitHub
  security advisory. We offer credit in the advisory unless you prefer to stay anonymous. Please
  keep the details private until the advisory is published.

## Scope

Holochart is a client-side library, so most relevant issues concern figures that come from an
untrusted source (user-supplied JSON, data from a third-party API, and so on). In scope, for
example:

- **Rich text in figures.** Titles, labels, annotations, `text`, `hovertext` and `hovertemplate`
  accept Plotly's pseudo-HTML subset (`<b>`, `<i>`, `<br>`, `<span style>`, `<a href>`, ...).
  Holochart parses it into a whitelisted tree and never builds HTML from it: unknown tags stay
  literal text, DOM hover labels are built from text nodes, and only a fixed set of `style`
  properties is applied. A way to get markup or script executed from figure text is a
  vulnerability.
- **Links in text.** `<a href>` keeps only `http:`, `https:`, `mailto:` and relative URLs
  (checked before and after percent-decoding); links open with `noopener`. A bypass of this
  filter (for example a `javascript:` URL that survives it) is a vulnerability.
- **Image sources.** The `image` trace keeps `source` only when it is a data URI.
- **Denial of service** from a small figure that hangs or crashes the page well beyond what its
  size suggests.
- **The IIFE build** (`<script>` tag) and the published packages themselves, for example
  unexpected network requests or globals.

Out of scope:

- `config` and other developer-supplied options are treated as trusted. For example, a custom
  modebar button's `icon.svg` is inserted as markup and its `click` handler runs as code; do not
  build `config` from untrusted input, or turn on `config.untrusted` (below) after merging it.
- Large figures that are slow or memory-hungry in proportion to their size.
- Problems in third-party dependencies with no demonstrated impact on Holochart (report those
  upstream), and issues in the browser, GPU driver or WebGL implementation.
- The documentation site and examples, unless they affect the published packages.

## Share links and the sharing service

A threat model for the share links and the optional sharing service under `deploy/`, from the
review in backlog REVIEW-1. The service is not hosted yet; the link viewer ships with the docs.

**Assets.** The visitor's browser session on the docs site, the operator's host and disk, delete
tokens, and what a publisher did not mean to make public.

**Attackers.** Anyone who writes a share link, anyone who calls the service's public routes, and a
page that embeds a chart.

| Threat                                    | Defence                                                                                                                                                                                                                         |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Script from a crafted link or chart       | The viewer replaces the figure's `config` with `untrusted: true` and no allowed origins, and draws in an opaque `sandbox="allow-scripts"` frame whose policy loads only the viewer's own scripts. Server pages escape all text. |
| Decompression bomb or deep nesting        | A fragment is at most 1 MiB and inflates to at most 16 MiB; nesting, array shapes and buffer paths are bounded (fuzzed in `share-fuzz.test.ts`). An upload is plain JSON of at most 2 MiB.                                      |
| Server-side requests from a chart         | Published and rendered figures may hold only embedded raster images; `config` is replaced, so no URL in a figure is fetched.                                                                                                    |
| Another site's page talking to the viewer | Messages are checked by source window and origin; the chart frame answers only on its private `MessageChannel` port.                                                                                                            |
| Deleting someone else's chart             | Deletion needs the 256-bit token given once to the first publisher; only its SHA-256 is stored, compared in constant time.                                                                                                      |
| Bypassing the edge                        | The origin needs the shared edge key and an allowed site, and listens on loopback unless told otherwise. The embed hostname accepts only reads.                                                                                 |
| Flooding publishing or rendering          | Per-client limits each minute for publishing (12), direct renders (6) and renders of a published chart past its preview (30), with an IPv6 /64 counted as one client; two preview renders at a time.                            |
| Filling the disk                          | `HOLOCHART_STORAGE_MB` caps what the records take on disk, tombstones included; past it, new charts get 507 before any rendering. It is **off by default**, so an operator has to set it.                                       |
| A deleted chart coming back               | A tombstone keeps its ID gone for good, so the same figure cannot be published again (backlog SHARE-6).                                                                                                                         |

The store is one writer on a private volume; the counts keep only daily totals, and the origin
writes no access logs.

## Figures from a model or another untrusted source

A figure written by a language model, or by a page a model read, can hold anything. Set
`config.untrusted: true` and your own `config.allowedOrigins` on such a figure, after any config
that came with it, so the figure can neither turn the guard off nor allow origins of its own:

```js
createChart(el, { ...figure, config: { ...figure.config, untrusted: true, allowedOrigins: [] } });
```

With it, before anything reads the figure:

- **Limits.** More than 1,000 traces, an array of more than 10 million values, a string of more
  than 100,000 characters, nesting deeper than 32 levels, or more than 50 million values in all
  rejects the call with a `ValidationError` (code `limit-exceeded`) instead of stalling the tab.
- **Guarded figure URLs.** Layout images (and a template's `imagedefaults`), marker images (and
  those style rules set), 3D environment and material textures, datasets, custom
  `geojson` and `config.topojsonURL` load only from `data:` URLs and the origins in `config.allowedOrigins`
  (`'self'` for the page's own). Other URLs are dropped with a warning.
  Use a browser policy to restrict assets and application code. [Privacy and network access](PRIVACY.md)
- **No links.** `<a href>` tags are removed from every string and their text stays, and no link
  in the chart opens, including one put together from a template and the values it shows.
  Decision-tree card links are removed.
- **No regular expressions.** Style rules with a `regex` condition are removed: a figure's pattern
  could take minutes on every point.
- **No markup.** Custom `config.modeBarButtonsToAdd` objects are removed; built-in button names
  stay.

The Holochart CLI and MCP server turn it on for every figure they are given.

### Where a figure reaches the DOM or the network

The audit behind `config.untrusted` (backlogv3 V3-AG12). A way past any of these is a
vulnerability.

| Figure input                                                                  | Where it goes                                      | Without `untrusted`                                        | With `untrusted`                                                                                 |
| ----------------------------------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Rich text (titles, labels, annotations, `text`, `hovertext`, `hovertemplate`) | WebGL text; DOM hover labels built from text nodes | Whitelisted tags only; never parsed as HTML                | Same, and no links                                                                               |
| `<a href>` in rich text                                                       | `window.open` on click, `href` of DOM hover labels | `http:`, `https:`, `mailto:` and relative URLs, `noopener` | Removed, and links assembled from parts don't open                                               |
| Decision-tree `href` (card links)                                             | `href` of the card's link                          | `http:`, `https:`, `mailto:` and relative URLs, `noopener` | Removed                                                                                          |
| `layout.images[].source`                                                      | `new Image().src` (a request)                      | Any URL                                                    | `data:` and allowed origins only                                                                 |
| `marker.image`, and style rules' `set['marker.image']`                        | `new Image().src` (a request)                      | Any URL                                                    | `data:` and allowed origins only                                                                 |
| A template's `layout.imagedefaults.source`                                    | `new Image().src` of images without a source       | Any URL                                                    | `data:` and allowed origins only                                                                 |
| `layout.scene*.lighting.environment`                                          | Image loader                                       | Built-in `studio` and `city` presets or a texture URL      | Presets, `data:` and allowed origins only                                                        |
| `material.matcap` and `line.material.matcap`                                  | Image loader                                       | Texture URL                                                | `data:` and allowed origins only                                                                 |
| `config.topojsonURL`                                                          | `fetch` of basemap files                           | Any URL; empty (the default) uses the bundled data         | Allowed origins only                                                                             |
| `datasets.<name>.url`                                                         | `fetch` of a data file, read into columns          | Any URL                                                    | `data:` and allowed origins only, no redirects, 256 MB at most; the guard checks the columns too |
| Trace `geojson` URL                                                           | `fetch` of custom map features                     | Caller-supplied URL, or use an inline GeoJSON object       | `data:` and allowed origins only                                                                 |
| `config.modeBarButtonsToAdd[].icon.svg`                                       | `innerHTML` of the modebar button                  | Inserted as markup (trusted config)                        | Removed                                                                                          |
| `image` trace `source`                                                        | Decoded in the page                                | `data:` URIs only                                          | Same                                                                                             |
| Accessible description and data table                                         | DOM                                                | `textContent` only                                         | Same                                                                                             |
| `toImageButtonOptions.filename`                                               | The download's file name                           | Used as given                                              | Same                                                                                             |
| Per-point colors (`marker.color`, `hoverlabel.bgcolor`, …)                    | CSS of DOM hover labels                            | Values that are not colors are not used                    | Same                                                                                             |
| Style rules' `regex` conditions                                               | A `RegExp` run on every point                      | Run as given                                               | The rule is removed                                                                              |
| Data arrays, strings, nesting                                                 | Memory and CPU                                     | Proportional to size                                       | Limited (see above)                                                                              |
