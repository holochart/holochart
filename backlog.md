# Holochart backlog

The list of open work, except the docs site's, which is in
[backlog-docs.md](backlog-docs.md). It replaces every earlier backlog; those are in
[docs/legacy/](docs/legacy/README.md) for history and for the old story IDs cited in code and
commits. Don't plan from them.

Written 2026-12-15 against `87a10ef3` (`integrate-preflight-work`). Each open item was checked
against the code instead of copied from its old checkbox. Performance figures come from earlier
recorded runs and were not measured again. Live hosted services were not checked.

## Where things stand

- **Nothing since the first alpha has shipped.** npm has `0.1.0-alpha.0`. This branch is 289 commits
  and about 255,000 added lines ahead of `main`, written mostly by unattended agents between
  2026-12-07 and 2026-12-14. Nobody has reviewed it, and its CI is red.
- **Much of the planned work is built:** async calc, scale and subplot registries, SVG, PDF and
  PowerPoint export, headless rendering, the CLI and MCP server, `<holo-chart>`, tile maps, editable
  charts, linked charts, the Python bridge, sharing code and themes.
- **What is missing is mostly proof and release work:** review, a green CI, real devices, screen
  reader users, published packages, and benchmarks from an idle machine.
- **Unfinished split work waits on GitHub** as `wip/performance-split` and `wip/track-r` (SPLIT). See [LAND-1](#land-1--leftover-worktrees-outside-git).

## How to use this file

| Field   | Meaning                                                                                 |
| ------- | --------------------------------------------------------------------------------------- |
| P0      | Before the next published alpha, or it blocks something that is                         |
| P1      | Before 1.0                                                                              |
| P2      | Later, or when someone asks                                                             |
| S, M, L | Hours; a day or two; a week or more of work                                             |
| Who     | `agent`: code in this repository. `owner`: accounts, money, devices, decisions, merging |
| Was     | IDs in the old backlogs                                                                 |

Rules, so this file doesn't drift the way the last ones did:

1. An accepted ADR wins over this file. Change a decision with an ADR.
2. Delete a story when it is merged to `main`. Git keeps the history; don't add progress notes here.
3. "Done" means merged, CI green and the "Done when" line met. "Verified locally" is not done.
4. Don't start a new epic while any P0 in LAND, REVIEW or REL is open, except where the order of
   work below says so.
5. Don't create another backlog file. Work on the docs site goes in
   [backlog-docs.md](backlog-docs.md); all other new work goes in an epic here.

## Order of work

Set by the owner on 2026-12-22: maintenance first, then what blocks the next alpha.

1. The alpha ([REL-2](#rel-2--claim-the-package-names), REL-3, REL-4 and REL-7).
2. Everything else by priority. Framework wrappers ([FRAME](#epic-frame-framework-wrappers)) are
   deferred.

Owner stories don't wait for their turn: REL-2, REL-7 and PROOF-2 can be done at any time.

## Decisions for the owner

Recommendation first. The first five hold up other work.

| #   | Decision                                                              | Recommendation                                                                               | Blocks           |
| --- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------- |
| 1   | How to land 289 commits                                               | Merge #63 into #57, then #57 into `main`; close #62. Review by package (REVIEW), not by diff | Everything       |
| 2   | Which unmerged module split to keep                                   | **Decided 2026-12-18:** `wip/performance-split`, with the import rules of `wip/track-r`      | SPLIT            |
| 3   | Python package name: `holochart-py` or `holochart`                    | `holochart` if it is free; decide before the first upload                                    | REL-2, REL-4     |
| 4   | Run a hosted sharing and render service?                              | Not yet. Ship links that carry the chart, and a self-host container                          | SHARE-3, SHARE-4 |
| 5   | Accept ADR-011 (worker calc) and ADR-030 (DOM-drawn traces)           | Accept both; keep `config.worker` off by default                                             | REL-5            |
| 6   | Confirm [release-criteria.md](docs/release/release-criteria.md)       | Confirm. Count the corpus by first frame without diagnostics                                 | REL-5            |
| 7   | May the default script contain fewer families, with an `-all` file?   | **Decided 2026-12-18:** yes; `holochart-all.iife.min.js` has everything                      | SPLIT-2          |
| 8   | May the first frame use the browser's font?                           | Try the embedded Latin subset first (SPLIT-3)                                                | PERF-3           |
| 9   | Do geo, graph and tile maps have to be stable for 1.0?                | No. Keep them `@experimental`                                                                | CHART-9          |
| 10  | Pay for an accessibility audit and for agent-eval model runs?         | The audit before 1.0; one eval run after the alpha                                           | PROOF-4, AGENT-3 |
| 11  | Second maintainer, succession plan, project npm scope and docs domain | Write the succession plan now; settle the scope and domain before beta                       | REL-6            |
| 12  | Turn on secret scanning, push protection and the dependency graph?    | Yes                                                                                          | LAND-2           |
| 13  | Keep WebGPU, HDR, the video studio and similar ideas unplanned?       | Yes; see [Not planned](#not-planned)                                                         | Nothing          |

---

## Epic LAND: get the branch onto `main`

### LAND-1 — Leftover worktrees outside git

**P2 · XS · owner** · Was: V3-AR4, BW-43, BW-44

Every loose commit and worktree was sorted on 2026-12-16:

- **Kept on GitHub** for the SPLIT epic: `wip/performance-split` (17 perf commits plus the
  performance-backlog snapshot: on-demand families, posters, the custom element, an embedded Latin
  font, selective ESM imports) and `wip/track-r` (a second module map and per-chart imports).
  `codex-minor-tick-labels` landed as CHART-1.
- **Ported:** the render worker reply check from full-release-check (#74). Its graph test fix was
  already on `main`.
- **Deleted** as stale or already on `main`: the bw27 and bw28 snapshots (about 570 files each on an
  old base), `codex-bw-46-release-integration` and the release-s-ports snapshot on top of it,
  `codex/bw-xs-ci-20261208`, `track-r`, and the full-release-check snapshot. Their worktrees are
  removed. Until git garbage-collects them, `git branch <name> <sha>` restores: bw27 `d13104f0`,
  bw28 `670322fd`, full-release-check `702c0ef1`, release-s-ports `32c2e29c`, bw-46 `55fc4a1f`.

Left, for the owner: five folders that keep root-owned files from container runs (about 23 MB).
The rest of the Holochart leftovers there (12 GB of old check output and package scratch) were
deleted on 2026-12-16; the other folders under `~/.codex/worktrees/` belong to other projects.

```sh
cd ~/.codex/worktrees && sudo rm -rf docs-modebar-share element-lazy-start full-release-check shader-programs tile-map-export
```

---

## Epic REVIEW: read the unattended work

No person has read this code. A story below marked "reviewed" was read by an agent on that date;
the others have not been reviewed yet. CI and tests passing is not a review: the same agent wrote
the code and its tests.

For every story: trace the code, and confirm each finding with a failing test or a small probe. Fix
P0 findings in place; add the rest here as stories. **Done when** the story lists what was read,
what was skipped and what was found, and each serious finding is fixed or has a story.

Look everywhere for tests that can't fail, raised budgets, new entries in `tests/known-flaky.ts`,
swallowed errors and duplicated mechanisms.

### REVIEW-1 — Sharing service and share links (reviewed 2026-12-17)

**Read:** `deploy/sharing/` (service, server, policy, store, embed, edge origin),
`deploy/cloudflare/` (worker, sharing routes, docs proxy), `deploy/render/options.ts` and the
pool's admission, the share codec in `packages/core/src/serialize/share*.ts`, the viewer
(`SharedViewer.vue`, `viewer.ts`, `viewer-assets/frame.js` and `embed.js`, the playground
transfer) and the container files. **Skipped:** publishing from Python (REVIEW-7) and
`<holo-chart>` (REVIEW-6).

**Fixed** (`review/sharing`): an IPv6 client could publish without limit by changing address
within its /64; renders of a published chart had no per-client limit, so one client could keep
the renderer busy and stop previews; a damaged link could leave the viewer with an empty error.
Added a codec fuzz test and the threat model in [SECURITY.md](SECURITY.md#share-links-and-the-sharing-service).

**Filed:** SHARE-5 (storage quota), SHARE-6 (publishing a figure again). **Minor, not filed:**
anyone can inflate the `link-made` count by sending an `Origin` header; behind a self-hosted
reverse proxy every client shares one rate-limit bucket (the proxy's address).

**Held up well:** the viewer's sandboxed frame and forced `untrusted` config, bounded inflate,
token hashing and constant-time checks, the signed edge with a read-only embed hostname, and the
edge cache gated by the origin on every request.

### REVIEW-2 — Untrusted figures (reviewed 2026-12-20)

**Read:** `packages/core/src/untrusted/`, rich text (`core/src/text/richtext.ts`, link and style
sanitizing) and every place its links open or reach the DOM, template substitution
(`runtime/src/fx/template.ts`), host CSS variables in templates (`73677e3b`:
`template-css.ts`, `auto-template.ts`), texture origins (`d0b9e2b3`), style rules, hover label
styles, the decision tree's cards, the MCP App and server, the export CLI's guard, and an
inventory of every figure-to-network and figure-to-DOM sink in `packages/*/src`. Every regex
literal in shipped code was timed against long repetitive input. **Skipped:** the Python package
(REVIEW-7), and a search for tests that can't fail.

**Fixed** (`review/untrusted`), each with a test that failed before:

- A link could be put together after the guard ran: `<` in a `hovertemplate` or `tickprefix` and
  `a href=…>` in the values it shows. No link opens in an untrusted chart now (pointer events
  carry `openLinks: false`).
- Removing links could join the text around them into a new link (`<<a>a href=…>`).
- A template's `imagedefaults.source` and a style rule's `marker.image` loaded any URL.
- A style rule's `regex` ran a figure's own pattern on every point: removed when untrusted.
- Decision-tree card links stayed: removed.
- Per-point colors are not checked when coerced, so `url(…)` reached hover label CSS (a request
  to any origin) and the unified label's swatch took extra declarations. Labels now use only
  colors that parse.
- The MCP App drew a model's figure with the model's own `allowedOrigins`.
- Five regexes on figure text took about 10 s on one 100,000-character string (the untrusted
  limit): tag stripping in legend titles, accessible text and parcats labels, slider names, and
  table cell descriptions.

**Minor, not filed:**

- The export CLI keeps a figure's own `allowedOrigins`, but its browser refuses every request to
  another origin.
- Arrow datasets skip the limits and link removal, but only JavaScript can pass one, not JSON.
- DOM hover labels still render an assembled `<a href>`, but the layer takes no pointer events.
- In trusted charts:
  - a rich-text link's `target` may be `_top` or `_self`, as in Plotly;
  - `traces-geo` fetches a `geojson` URL of any scheme;
  - the CSV number pattern in express is quadratic on a long run of digits.

**Held up well:**

- Rich-text styles: `url(`, `expression(` and markup are refused after entities are decoded.
- `sanitizeHref`'s protocol check, whitespace tricks included.
- Host CSS variables: only a whole `var(--name)` is resolved, and the result is guarded again.
- SVG, PDF and PPTX export escape text, and export no links.
- Fonts come only from the app's registry.
- Maps in untrusted mode: blank styles and escaped attribution.
- `image` traces take `data:` URLs only.
- The MCP server's tools pass no allowed origins.
- Troika's Unicode fallback download is documented in PRIVACY.md.

### REVIEW-5 — Trace packages and rendering (reviewed 2026-12-24)

**Read:** picking (`packages/render/src/picking/`: the point index and its worker and sliced
builds, the 2D picker, the GPU pass), point density (`traces-basic/src/scatter/density*.ts` and
its switch in `plot.ts`; `traces-map/src/density-*.ts`, `scattermap-density.ts`), geographic
marker directions and standoff, line cuts on interrupted projections (`object-seams.ts`), clipping
to the axes in 3D (`scene/clip.ts`, `clip-view.ts`, `clip-contour.ts`, `scene/pick.ts`), and tile
maps (`view.ts`, `map-overlay.ts`, `ground-hover.ts`, `selection.ts`, `scattermap.ts`).
**Skipped:** the statistics, finance, hierarchy and graph traces, the shaders of cone, surface,
volume and streamtube, the rest of the globe, and a search for tests that can't fail.
`tests/known-flaky.ts` is empty.

**Fixed** (`claude/review-5`), each with a test that failed before:

- After a GPU pick that hit nothing, the next frame of a 3D chart without shadows still drew the
  old data. The pick set three.js's frame number back, and three.js uploads a geometry once per
  number.
- Point density was missing after a lost WebGL context came back: the counts were not redrawn.
- On a globe, `marker.angleref: 'previous'` hid a visible marker whose previous point was on the
  far side.

Paged point density (above 16 million points) set the frame number back in the same way. That is
fixed too, by reasoning only: no test draws that many points.

**Held up well:** the packed index and its fallback when the worker fails, dropping picks made for
an older view, the density estimate and its two thresholds, marker bearings compared with Plotly's,
and the clipping, which drawing and picking share.

`share.spec.ts` "the interactive gallery globe restores" failed once in `three (latest)` on
2026-12-23 (the drag never reached `layout.geo`), then passed 190 local repeats, 130 of them
under load. Cause unknown, and reading `#move` and `#commit` in
`packages/traces-geo/src/geo/component.ts` did not explain it. If it fails again, log the pointer
and `relayout` events, and look at `#commit`, which hides a failed relayout.

### REVIEW-6 — Export, CLI, MCP and the custom element (reviewed 2026-12-24)

**Read:** `packages/export/src/` (CLI, headless page and its routes, Express and Plotly input,
posters, share links, PowerPoint refresh) except the JSON Schema writer, `packages/mcp/src/`, the
browser exporters in `packages/runtime/src/export/` (SVG, PDF, PowerPoint, raster, CSV), and
`<holo-chart>` (`packages/holochart/src/element/`). **Skipped:** `json-schema.ts`, the line, arc and
image metadata writers, and opening the files in PowerPoint or a PDF viewer.

**Fixed** (`claude/review-6`), each with a test that failed before (the last one's test can only
fail once the version changes):

- `convert_plotly_figure` and `validate_figure` returned typed arrays as `{"0": 1, "1": 2}`, so a
  figure from Plotly's Python library, which sends numbers as base64, came back unusable.
- Sharing an Express spec failed or, when its data was a list of rows, gave a link to a chart
  without the data (`share_chart` and `holochart share`).
- A request for `//` ended `holochart-mcp --http`. Any web page could send one to a local server.
- The server's version was written in its source, so it would have stayed at `0.1.0-alpha.0`.

**Held up well:** text in SVG, PowerPoint and poster HTML is escaped, with characters XML forbids
removed; CSV cells can't start a formula; the headless page can load only the installed bundle; a
deck can't name the host that a refresh contacts, and `refresh` and `--poster` don't overwrite
files; the MCP server reads no local files and refuses other hosts' names; `<holo-chart>` drops
what a disconnect, a new figure or a new `src` has overtaken.

### REVIEW-7 — Python (reviewed 2026-12-24)

**Read:** every module in `packages/holochart-py/src/holochart/`, the view and the host pages in
`frontend/`, `build_assets.py` and the CI workflow. Dash 4.5, Panel 1.9 and Streamlit 1.68 were
opened in Chromium with a figure that changes. **Skipped:** `release_build.py`, `hatch_build.py`,
marimo in a browser, and publishing to the real service.

**Fixed** (`claude/review-7`), each with a test that failed before, except the last one:

- Changing `config`, `width` or `height` threw away every in-place update (`restyle`,
  `extend_traces`, …) and went back to the assigned figure.
- An update waiting for a draw was applied to a figure assigned after it, and a view opened at that
  moment could copy the old figure.
- Masked NumPy values were drawn as data. An empty matrix or a zero-dimensional array raised.
- Panel refused a Plotly Figure or JSON string assigned after construction, and missed arrays in
  any trace but the first.
- Dash ignored `height` in a callback and lost props set while `widget.js` was loading.
- Streamlit returned the old figure's selection together with an event on the new figure.

**Filed:** PY-3 (updates sent before a view is ready). Automated host checks were already PY-2.
**Minor, not filed:** `range`, `set` and pandas periods raise "not JSON serializable"; a selection on
a heatmap has points but no `selected_points`.

**Held up well:** byte order, strides, slices and narrowing in the binary columns; private links use
no network; publishing asks first, accepts HTTPS only, follows no redirect and checks the returned
ID; events reach Python once per click; a view closed during its first draw is released.

---

## Epic REL: publish and leave alpha

### REL-2 — Claim the package names

**P0 · S · owner** · Was: adversarial 6

Check and claim `holochart` on npm, and `holochart` and `holochart-py` on PyPI. Nothing in the
repository shows they are claimed, and availability was not checked.

### REL-3 — Publish the next alpha to npm

**P0 · S · owner, after LAND and REVIEW-1 to 4** · Was: V2-A4, BW-46

Publish from `main`. Three names have never been published and need a first publish with the token:
`@mk7s/holochart-export`, `-mcp` and `-traces-map`. Check that the version PR (#56) regenerates with
all 19 packages. Then set up npm trusted publishing: bind each package, set
`NPM_TRUSTED_PUBLISHING=true`, release once, revoke `NPM_TOKEN`. Then check from the public CDN:
a choropleth, the copied `<holo-chart>` snippet, and StackBlitz for the 20 examples that wait for
this release.

### REL-4 — Publish the Python package to PyPI

**P0 · S · owner, then agent** · Was: V2-H1, V3-P1

Create the trusted publisher on PyPI and the `pypi` environment on GitHub, set
`PYPI_PUBLISHING=true`, and release ([releasing.md](docs/release/releasing.md)). **Done when**
`pip install` in a fresh environment draws a chart, and the docs no longer say to install from a
clone.

### REL-5 — Beta criteria

**P1 · S · owner decides, agent updates** · Was: V2-A2, V2-A4

Confirm `release-criteria.md`, refresh its states (all dated 2026-10-11), decide ADR-011 and ADR-030,
and add ADR-030 and ADR-031 to the index in `ARCHITECTURE.md`. Then decide when to leave Changesets
pre mode.

### REL-6 — One person, personal infrastructure

**P1 · S · owner** · Was: adversarial 5

A succession and escrow section in `GOVERNANCE.md`, a second person with publish rights, and a
project npm scope and docs domain before beta.

### REL-7 — Deploy the docs, with pull request previews

**P0 · S · owner** · Was: V2-I5, V4-L2

- Deploy after the merge. The live site has no `llms.txt` or figure schema (404), and links made by
  Python, the CLI and the MCP server open its viewer page.
- **Before the merge:** add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to the `docs`
  environment. It has no secrets, so the docs workflow will fail on `main`. Or keep deploying by hand.
- Then set the repository variable `DOCS_DEPLOY_ENABLED` to `true`; the deploy is skipped until then
  (`docs/release/docs-hosting.md`).
- Create a `docs-preview` environment with the same secrets.
- Check how the host serves `open-data-assets/duckdb-mvp.wasm-gzip`: if it compresses it again, the
  Parquet pages wait 20 s (as `vitepress preview` made them).
- Run the two link checks in `deploy/sharing/` and `apps/docs/scripts/` against the live site.

---

## Epic PROOF: evidence for the claims

### PROOF-2 — Benchmarks from an idle machine

**P0 · S · owner runs, agent publishes** · Was: V3-W1, V3-S1, V3-P3, V2-A1

The published comparison is from 2026-12-06 at load 57 with uncommitted changes, and lacks the
heatmap, stream, 200-chart, hover and memory scenarios. Run `pnpm bench:compare`, `pnpm bench:gpu`
and the notebook benchmark on an idle machine and publish every result, losses included. Add a Mac
and an integrated GPU when available (P1).

### PROOF-3 — Real browsers and devices

**P1 · M · owner** · Was: V2-J1, PL-M2, V2-C6, adversarial 8

One recorded pass per release of the checklist in `docs/release/browser-support.md` (no box is
ticked): Safari, iOS, Android Chrome and desktop Firefox. In the same session, run
`pnpm bench:load:devices`, pan 10M points, and orbit a 2M-triangle mesh on an integrated GPU (30 fps
or more). Make no page-load speed claim before this.

### PROOF-4 — Accessibility audit

**P1 · M · owner, agent fixes** · Was: V3-Y1, V2-F5

NVDA and JAWS on Windows, VoiceOver on macOS and iOS, TalkBack, across every chart family, some of it
by people who rely on them. Publish a WCAG 2.2 AA conformance report. Agent first: add the missing
NVDA checklist.

### PROOF-5 — Apps and hosts nobody has opened

**P1 · S · owner** · Was: V4-S1, V4-S2, V4-T1, V2-H4, V2-D1

Copy and `.pptx` export in PowerPoint, Keynote and Word; a signed-in Colab run; the MCP app in a real
chat client; a long share link through Slack, Teams, Gmail and iMessage. Record dates in the docs
tables that now say "Not verified". Then set the share link limit from the result (64 KiB is a guess).

### PROOF-6 — Plotly compatibility, stated honestly

**P1 · M · agent** · Was: V3-W3, V2-E1, adversarial 7

Of 1,308 Plotly test charts, 98.5% draw, 78.7% draw without diagnostics and 1.5% match Plotly's
pixels within 2%. Lead with the first two, and find a visual comparison that means something, such as a Plotly-like
template. Fix the 19 that fail to draw. The 79 with unsupported
types are in CHART.

---

## Epic SPLIT: smaller scripts and imports

Port the rest of `wip/performance-split` story by story (decision 2). SPLIT-1 landed the module map
(`pnpm graph:modules`), the import rules of `wip/track-r` (`tests/architecture/import-boundaries.ts`,
whose baseline may only shrink) and the per-trace modules. SPLIT-2 made `holochart.iife.min.js` a
core script with the basic traces (538.5 kB gzipped, from 708.6 kB): it loads the statistics,
scientific, hierarchy and financial families and Express on demand, `Holochart.preload()` starts
them early, and `holochart-all.iife.min.js` has everything in one file.

### SPLIT-2 — The rest of the small default script

**P1 · M · agent** · Was: PL-B1, V2-G4

Add graph and tile-map add-ons, which script-tag users can't get today. A line chart loads one
script of 73% of the original bytes, with no font request; **done when** it is at most 70%.

### SPLIT-3 — Asset URLs that can be cached for long

**P1 · S · agent** · Was: PL-B3

The default font's Latin subset is in the scripts. Left: port the versioned asset URLs of
`wip/performance-split` (`253ed8d1`), so the docs site's viewer and embed files can be cached as
immutable. **Done when** a deploy never serves an old file under a new page.

### SPLIT-4 — A smaller `/core`, and `/validate`

**P1 · L · agent** · Was: PL-R2, PL-R5, PL-R8

`/core`, `/all` and a subpath per type exist, and the docs have a "Choosing an import" page. What is
left is size: `/core` with `/scatter` is 235.8 kB gzipped without three.js (2026-12-24). Measured
parts: core and scatter with no component 166 kB; axes and titles add 17 kB from source but 39 kB
from `components`' single-file build, so ship that package as several files; the other components
add 35 kB, themes 4 kB and the named colorscales 9 kB, so load them when a figure uses them. Move
validation into its own `/validate` entry. **Done when** `/core` and `/scatter` together are at most
175 kB gzipped without three.js.

### SPLIT-5 — Automatic loading

**P1 · M · agent** · Was: PL-R6, PL-R7, PL-P2

An `/auto` entry that loads what a figure needs, used by `<holo-chart>`, the Plotly entry and the
Python widget. Not started anywhere.

### SPLIT-6 — Modebar and annotations on demand

**P2 · S · agent** · Was: PL-R4

The only two components still always loaded. Drafts are in the last commit of `wip/performance-split`.

---

### SPLIT-7 — Code that only on-demand chunks use

**P2 · S · agent**

Some helpers download with the first chart although only an on-demand chunk calls them: the drawing
helpers in `components/src/shapes/draw.ts` (about 5 kB minified, used by the shapes view) and
`layoutPieText` in `traces-basic/src/pie/text.ts` (3.7 kB, used by the pie view). Move them into
those chunks, as REVIEW-3 did for the insight and marker helpers. The core + geo bundle has 12 bytes
left under its budget, so look for one there too.

## Epic PERF: speed people can feel

### PERF-1 — First draw of everyday charts

**P1 · L · agent** · Was: V2-C2, V2-B2, adversarial 2

100,000 points take 407 ms against a 1.0 limit of 300 ms. 10,000 points take 217 ms, against 33 ms
for d3 on canvas. Both are from the busy run, so measure again first (PROOF-2), then set a budget in
CI. What is left is mostly buffer creation and first shader compilation, which workers can't fix.

### PERF-2 — Append to candlestick charts

**P1 · M · agent** · Was: V2-C5

Appending to 100,000 candles takes 83.8 ms. Keep the geometry and upload only the new range.
**Done when** it fits in one 16 ms frame. Append for bar, heatmap and `scatter3d` doesn't exist (P2).

### PERF-3 — Text on the first frame

**P1 · M · agent, after decision 8** · Was: PL-C2, PL-C1

Glyph generation was the largest block of our own code at startup (157 ms, software GPU). Worker
pilots were mixed; don't repeat them. Also try `compileAsync` (gained 10 ms in a pilot).

### PERF-4 — Performance gate calibration

**P1 · S · agent** · Was: PL-M1, PL-M3

The calc and layout check now measures in turns and repeats a case before failing it
([ci-benchmarks.md](docs/perf/ci-benchmarks.md#why-pages-and-not-samples)). What is left:

- Watch it on hosted runners. If it stays steady, narrow the 20% budget of `histogram2d.calc.100k`
  back to 10% (ledger in `tools/bench/src/ci/policy.ts`).
- The page load gate may be noisy too: two identical builds differed by 84 to 169 ms against a limit
  of 50 ms plus 10%. If `page load (SwiftShader)` fails on noise again, compare CPU profiles of base
  and head first (`--cpu-profile script.line.desktop.first`).
- Look into the playground's layout shift (0.737 in one run).

### PERF-5 — Later, after measuring

**P2 · agent**

- Precision at extreme zoom: write the failing test first (V2-C4).
- 3D mesh level of detail, only if PROOF-3 misses 30 fps (V2-C6).
- Order-independent transparency above 500,000 triangles (V2-C7).
- 100M points pan at 8 fps; linked brushing runs at 51 to 55 fps against 60 (V3-S1, V2-F2).
- Heatmap 4096² first draw, 158 ms against 100; solid lines at 2.56 times `Line2` against 2 (V2-C2).
- SVG posters match the live chart for two chart types; use WebP for the others (PL-P1).
- A two-week spike of 2D without three.js, after SPLIT (PL-B5).
- A grid helper for dashboards, and delaying charts that start off-screen (V3-S4).
- Measurements never taken: lasso over 1M points against 50 ms, large user GeoJSON, several maps on one
  page.

---

## Epic API: a contract others can build on

### API-1 — Freeze the plugin API

**P1 · L · agent, owner approves** · Was: V2-B8, V3-D2

Barely started. The experimental surface has grown: 136 tags in runtime, 519 in render, 98 in core.

- Make the trace, component, subplot, scale and lifecycle contracts public, and export the types they
  mention.
- Move plumbing to `/internal` entries, with a lint rule that built-in traces use only the public
  contract.
- Three example plugins (trace, component, scale) built outside the workspace from packed packages.
- Write `extending/component-plugin.md`, still a stub; then publish `create-holochart-trace`.

### API-2 — Small gaps

**P2 · S · agent**

Public `dataToWorld` and `worldToData`; `repairFigure` from the main package; a JSON round-trip test
over every serializable gallery example (P1); figure schemas as release assets (P1).

---

## Epic FRAME: framework wrappers

Deferred on 2026-12-18 by the owner's decision: no JavaScript framework wrappers for now.
`<holo-chart>` works in any framework that renders HTML.

### FRAME-1 — React

**P2 · M · agent** · Was: V2-G2

No wrapper exists. The old plan waited for the plugin API, but a wrapper only needs `<holo-chart>` or
`react()`. Typed props and events, a chart ref, StrictMode, hot reload and server rendering, and a
fixture app in CI. **Done when** it mounts, updates, resizes and unmounts without a leak. Finish
`guides/frameworks.md`, still a draft, with it.

### FRAME-2 — Vue, Svelte, Angular

**P2 · M · agent**. After React has users.

---

## Epic CHART: chart types and Plotly gaps

Ordered by how many of Plotly's 1,308 test charts need them. That is a proxy: no user has asked yet.

### CHART-2 — Contours on isosurface and volume

**P1 · M · agent** · Was: V2-E15 · 18 charts. `packages/traces-3d/src/isosurface/index.ts:22`.

### CHART-3 — Ternary

**P1 · L · agent** · Was: V2-E4 · 18 charts

`layout.ternary`, `scatterternary` and the Express builders, on the polar subplot's pattern.
**Done when** Plotly's soil triangle renders with hover and zoom.

### CHART-4 — Scatter attributes

**P1 · M · agent** · Was: V2-E9 · 20 charts

`marker.gradient`, `marker.angleref`, `marker.standoff`, `line.backoff`, `cliponaxis`, `scattermode`
and `scattergap`, and `xhoverformat`/`yhoverformat` on every cartesian trace.

### CHART-5 — Attributes shared by every trace

**P1 · M · agent** · Was: V2-E11 · 11 charts

Template fallbacks, the remaining font properties (the renderer already supports most), `coloraxis`
on parallel plots, `tickformatstops` and `labelalias` on colorbars.

### CHART-6 — Axis and annotation gaps

**P1 · M · agent** · Was: V2-E13, V2-D4

- Accepted today but doing nothing: `tickmode: 'sync'`, and annotation `hovertext` and `hoverlabel`.
- Bugs: `unhover` always sends no points; `clicktoshow` in one subplot can toggle an annotation in
  another.
- `tickson` and `labelalias`.

### CHART-7 — Quiver

**P1 · M · agent** · Was: V2-E7. Plotly's attributes; its examples render unchanged.

### CHART-8 — Time zones on date axes

**P1 · M · agent** · Was: V2-E12. Correct across daylight saving in ticks and hover; UTC inside.

### CHART-9 — Tile maps, geo and graph

**P1 · M · agent, owner for keys** · Was: V2-E3, V2-E17

- Owner: a CARTO key and an ArcGIS token, then one live check. Only recorded responses were tested.
- Missing attributes: clusters, marker angle and size, `texttemplate`, `zmid`, `zauto`, `fitbounds`.
- Graph: hidden groups still affect the layout; large cyclic graphs create 122,000 helper nodes from
  5,000 and take seconds.

### CHART-10 — Sankey hover and sorting

**P1 · S · agent** · Was: V2-E16. Node and link hover labels, `direction`, `node.sort`, `link.sort`.

### CHART-11 — Later

**P2 · agent**

Carpet (49 charts), Smith (10), world calendars (4), math text, bar and pie attribute tail (5), the
rest of V2-E13, streamline, dendrogram, size legend for bubbles, copying selected rows, hiding overlapping labels, graph facets and frames, tiled export beyond the GPU limit,
labels that wrap, current hover label in exports, Express tile-map builders, globe depth tests and
lighting, animated `graph3d` layout, mesh loaders, pattern fills for shapes.

---

## Epic INTL: languages

### INTL-1 — Translations

**P1 · S · owner** · Was: V2-F7. Ten interface translations are machine-made. Get native reviews, or
say so in the docs.

### INTL-2 — Right-to-left layout

**P2 · L · agent** · Was: V2-F7. Nothing mirrors today; Arabic and Hebrew interface strings are missing.

---

## Epic PY: Python after PyPI

### PY-1 — Full catalogue and HTML output

**P1 · L · agent** · Was: V2-H3. Geo, graph and map traces in the widget, loaded on demand, and
`to_html` in standalone and CDN modes.

### PY-2 — Hosts in CI

**P2 · M · agent** · Was: V3-P2, V2-H4, V4-T2. Automated checks for Streamlit, Dash, marimo and Panel, theme
tests with Bootstrap and Bokeh variables, and a Binder image.

### PY-3 — Updates sent before a view is ready

**P1 · S · agent** · Found in REVIEW-7. `chart.restyle(…)` or `extend_traces(…)` is lost when no
view listens yet: before the widget is displayed, or in the same cell right after it. The script
drops the message and Python shows no error. Keep such updates until the first draw, without
resending a long stream. anywidget's `initialize` hook covers the time after the script has loaded;
the time before needs a synced trait. **Done when** both orders work in JupyterLab.

---

## Epic SHARE: sharing

Links that carry the whole chart need only the docs site (REL-7). Everything hosted waits for
decision 4.

### SHARE-2 — Self-host container

**P1 · S · agent builds, owner picks the registry** · Was: V4-R4, V2-D3. `deploy/render/Dockerfile`
builds and serves every format (checked by hand on 2026-12-23, when its missing Corepack was fixed),
but CI never builds it. Smoke-test it in CI, publish it, then replace the build step in
`guides/hosted-rendering.md` with the published image. The image is 5 GB unpacked: look for savings.

### SHARE-3 — Policies for a hosted service

**P2 until decision 4 is yes, then P0 · S · owner** · Was: V4-R5. Limits, cost and funding, terms,
privacy, an abuse contact and a takedown process.

### SHARE-4 — Host it

**P2 · M · owner, agent** · Was: V4-L3, L4, L5, L7, L9, R1, R2, R3, F3. The code is built. Left: a
host with a private volume, separate public and embed origins, the deploy check scripts, previews
checked in Slack, Discord and LinkedIn, embed provider registration, render cost per 1,000, and
recipes for READMEs, email and bots. Needs SHARE-3 and SHARE-5.

### SHARE-5 — A storage quota for the sharing service

**P1 before SHARE-4 · S · agent** · From REVIEW-1. Every publication is stored until it expires
or is deleted, up to 2 MiB of chart and 2 MiB of preview each, with no total limit: rate limits
slow a flood but don't stop a full disk. Add an operator setting for total bytes (and perhaps a
daily publication budget) that refuses new charts with 507 when reached, and a test.

### SHARE-6 — Publishing the same figure again

**P2 · S · agent, owner decides** · From REVIEW-1. A chart's ID is the hash of its content, so:
after deletion or expiry the identical figure can never be published again (410); a second
publisher of an identical figure gets no delete token and the first publisher's expiry. Decide
whether a tombstone may be replaced (the old URL would work again) or the ID should take a
random salt, then make the response say what happened.

---

## Epic AGENT: agents that make charts

### AGENT-1 — Publish the MCP server

**P1 · S · owner, agent** · Was: V3-AG4, V3-AG11. Add `mcpName`, publish with REL-3, then list it in the
registries.

### AGENT-2 — Example index

**P2 · S · agent** · Was: V3-AG7. Add thumbnails and descriptions, serve it with the docs, use it in
the eval.

### AGENT-3 — Run the eval once

**P1 · S · owner pays, agent runs** · Was: V3-AG9. 211 tasks and a harness exist; no model has been
run. Add the missing SDK dependency, publish the result, and write "Common mistakes" from it.

### AGENT-4 — Datasets from a URL

**P2 · M · agent** · Was: V3-AG6. CSV, JSON, Arrow and Parquet, limited by `config.allowedOrigins`.

---

## Epic DOCS

Moved to [backlog-docs.md](backlog-docs.md), DOCS-2 included.

---

## Not planned

Dropped because nobody has asked, the condition to start was never met, or something replaced it.
Reopen one with a user request.

- **Rendering:** WebGPU backend; OffscreenCanvas (ADR-031); HDR output; shader hooks and
  post-processing; a fallback without WebGL2; GPU binning for `histogram2d`, slower than the CPU in
  the probe.
- **Products:** video package and studio; WebXR; Google Slides add-on; editable PowerPoint charts;
  live embeds; a hosted 10m basemap.
- **Charts:** extruded variants of shapes, candles, funnels, gauges and treemaps; animated
  streamtubes; GraphML import; GPU graph simulation.
- **3D variants and helpers:** the ledger's 17 "evaluate an extruded version" rows.
- **Other:** adding `@example` to all 2,288 older exports (the check on new ones stays); sonification until PROOF-4 has real users; SVG export without a browser; V8 compile hints;
  an import codemod; token-count table; an example attribute coverage target; `next` snapshots;
  Excel files in the drop page.
- **Non-goals:** pixel-identical Plotly output, Plotly `transforms`, a Dash-style app framework.

## Where the old IDs went

Anything not listed was found done in the code or is under "Not planned". See also
[docs/legacy/README.md](docs/legacy/README.md).

| Old                               | Now                                        |
| --------------------------------- | ------------------------------------------ |
| V2-A1, A2, A4                     | REL-5, REL-3, PROOF-2                      |
| V2-A3, J2, J3                     | LAND-2                                     |
| V2-B2, C2 to C7                   | PERF                                       |
| V2-B8, V3-C3, V3-D2               | API-1                                      |
| V2-C1, J1                         | PROOF-3                                    |
| V2-D3, D4, D5                     | SHARE-2, CHART-6, CHART-11                 |
| V2-E1 to E19                      | CHART, PROOF-6                             |
| V2-F2, F5, F7                     | PERF-5, PROOF-4, INTL                      |
| V2-G2, G4                         | FRAME, SPLIT-2                             |
| V2-H1, H3, H4                     | REL-4, PY-1, PROOF-5 and PY-2              |
| V2-I1, I2, I3, I5                 | REL-3, DOCS-2, API-1 and FRAME-1, REL-7    |
| V3-W1, W2, W3                     | PROOF-2, done, PROOF-6                     |
| V3-S1, S4, Y1, P1, P3             | PERF-5, PERF-5, PROOF-4, REL-4, PROOF-2    |
| V3-AG4, AG6, AG7, AG9, AG10, AG11 | AGENT; AG10 done                           |
| V3-AR4                            | LAND-1                                     |
| V4-L, V4-R, V4-F3                 | SHARE, REL-7, PROOF-5                      |
| V4-S1, S2, T1, T2                 | PROOF-5, PY-2                              |
| PL-M                              | PROOF-3, PERF-4                            |
| PL-B, PL-R, PL-P2                 | SPLIT                                      |
| PL-C1, C2, P1, B5                 | PERF-3, PERF-5                             |
| BW-08, BW-43 to BW-46             | LAND-1, LAND-2, REL-3                      |
| PC02, PC03, PC06                  | Done, PROOF-6, REL-3                       |
| PC09, PC14, PC15, PC16            | PROOF-3, PROOF-4, PROOF-2, PERF-1          |
| PC10, PC11                        | CHART-6                                    |
| PC13, PC24, PC25                  | CHART-11                                   |
| PC17, PC29                        | FRAME                                      |
| PC18, PC19, PC20                  | API-1, DOCS-2, REL-5                       |
| PC22, PC23, PC26, PC28            | CHART-9, CHART-3, CHART-7, SHARE-2         |
| BW-13, BW-39, BW-40               | LAND-2, REL-7, PERF-5                      |
| Adversarial 1 to 11               | LAND, REVIEW-1, REL, PROOF, PERF-1, DOCS-1 |
