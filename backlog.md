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
4. Don't start a new epic while any P0 in LAND, REVIEW or REL is open.
5. Don't create another backlog file. Work on the docs site goes in
   [backlog-docs.md](backlog-docs.md); all other new work goes in an epic here.

## Order of work

1. [LAND](#epic-land-get-the-branch-onto-main): save the stray work, get CI green, merge.
2. [REVIEW](#epic-review-read-the-unattended-work): read the riskiest code before it is published.
3. [REL](#epic-rel-publish-and-leave-alpha): claim the names, publish to npm and PyPI, deploy the docs.
4. [PROOF](#epic-proof-evidence-for-the-claims): honest numbers.
5. Everything else by priority. Framework wrappers ([FRAME](#epic-frame-framework-wrappers)) are
   deferred.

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
| 7   | May the default script contain fewer families, with an `-all` file?   | Yes, before anyone depends on it                                                             | SPLIT-2          |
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

### LAND-2 — Follow-ups from making CI green on PR #63

**P1 · S · agent** · Was: V2-A3, V2-J2, V2-J3

Every check on PR #63 passed and it merged on 2026-12-16 (`b3b78934`). What that work left:

- Run both nightly workflows on `main` once #57 is in; the Firefox leak test fails some nights.
- Coverage margin is thin: components functions 80.5 of 80, branches 70.2 of 70.
- `tests/interaction/sankey-flow.spec.ts` "move over time" failed once on #57 and passed on its
  retry: time advanced but no particle moved, as if the path texture was empty or rebuilt between
  the two samples. Find out why before adding it to `tests/known-flaky.ts`.
- `scatter.calc.100k` and `scatter.calc.1m` measure 0.0 ms: scatter calc reuses a Float64Array
  input as is, and the bench builds its data as Float64Array, so the cases no longer cover the
  coordinate conversion. Give them input that needs converting (a plain array, or a log axis).
- When the docs are deployed, check how the host serves `open-data-assets/duckdb-mvp.wasm-gzip`:
  if it compresses it again, the Parquet pages wait 20 s (as `vitepress preview` made them).
- `page load (SwiftShader)` failed once on noise (±40 ms between runs). If it fails again,
  compare CPU profiles of base and head (`--cpu-profile script.line.desktop.first`) first.
- `histogram2d.calc.100k` has a 20% budget for measured noise (ledger in
  `tools/bench/src/ci/policy.ts`); narrow it if a steadier measurement is found.

**Done when** both nightly workflows pass on `main` and the bench cases measure real work.

### LAND-3 — Merge, in order

**P0 · S · agent, except the owner line** · Was: adversarial 1 and 4

#62 and #63 merged into `npm-release-preflight`, and #57 merged it into `main` on 2026-12-16
(`d38aa4f7`). Left: the four Dependabot PRs (#58 to #61) were asked to rebase on the new `main`;
merge the ones that pass. #56 (version packages) regenerates from `main`'s changesets; merging it
versions the packages, and publishing then waits for `RELEASE_ENABLED` and the `npm` environment's
approval: owner's call (REL stories).

- **Owner:** the docs deploy is skipped until the repository variable `DOCS_DEPLOY_ENABLED` is
  `true`. Before setting it, put `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in the `docs`
  and `docs-preview` environments (`docs/release/docs-hosting.md`, maintainer setup).

### LAND-5 — Move to Vitest 5.1

**P2 · S · agent**

`pnpm-workspace.yaml` holds `vitest`, `@vitest/coverage-v8` and `@vitest/browser-playwright` at
5.0, and `.github/dependabot.yml` ignores 5.1 and later. Vitest 5.0.5 (#79) already brought the
two failures 5.1.2 had, and both are fixed: text is no longer typeset where there is no `self`
(Node, where troika's own promise rejected unhandled), with one warning instead, and
`tests/property/setup.test.ts` makes every repeat of its `it.fails` test throw. What is left is
to lift the Dependabot ignore, take 5.1 and see CI through, the `three` jobs included.

**Done when** the pins are back to `^5.1` and CI passes.

### LAND-6 — Flatbush 4.9

**P2 · S · agent**

`packages/render/src/picking/point-index-steps.ts` builds the point index step by step, so a large
index can be prepared without blocking. It copies Flatbush 4.6.2's packing and partition code and
writes to its private fields (`_boxes`, `_indices`, `_pos`). Flatbush 4.9 changed those, and the
builder never finished (`point-index-steps.test.ts` hung CI on Dependabot #71). Flatbush is pinned
to exactly 4.6.2 in the catalog, and Dependabot ignores it.

Port the adaptation to the current Flatbush, or stop depending on its private fields: build the
packed bytes in this file and hand them to `Flatbush.from`. Then lift the pin.

**Done when** the pin is a range again and `point-index-steps.test.ts` passes on the latest
Flatbush.

### LAND-7 — MapLibre after 6.11

**P2 · S · agent**

MapLibre 6.11.2 ships `maplibre-gl.mjs` (149 kB gzipped) and `maplibre-gl-worker.mjs` (6 kB),
which share `maplibre-gl-shared.mjs` (147 kB), so a page loads the shared code once. In 6.21.0
(Dependabot #77) the two are self-contained: 302 kB and 150 kB, which duplicates about 150 kB. The
headless MapLibre module that `packages/export` bundles went from 150 to 304 kB. Dependabot ignores
`maplibre-gl` 6.12 and later.

Find the release that changed the packaging and check whether upstream knows about it. Then either
stay on the last version that shares the chunk, or move with a measured budget change, and lift the
Dependabot rule.

**Done when** the Dependabot rule is gone and the tile-map and headless MapLibre budgets hold.

---

## Epic REVIEW: read the unattended work

No person has read this code. Two agent reviews were started on 2026-12-15 and stopped before they
reported anything, so **nothing below has been reviewed yet**. CI and tests passing is not a review:
the same agent wrote the code and its tests.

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

### REVIEW-3 — Runtime races and leaks

**P0 · L · agent** · `packages/runtime` (+24,700 lines)

Async calc that is overtaken by a newer update, updates and exports during a calc, destroy while
something is loading, workers that fail or are blocked by a content security policy, and the WebGL
context budget.

### REVIEW-4 — Components loaded on demand, and editing

**P0 · M · agent** · `packages/components` (+3,900 lines)

Legends (`1ef2ef81`) and colorbars (`6a19e15e`) now load late: check destroy before load, update
during load, export before load, a failed load and layout shift. Then in-place editing
(`1e70c901`), fitting ranges around inside labels (`2a0c734c`) and modebar events (`e29b8b04`).

### REVIEW-5 — Trace packages and rendering

**P1 · L · agent** · `packages/traces-*`, `packages/render`

Correct results first: density switching and paging (`d656fc9d`, `848c3ca2`), picking in the worker
(`384ed70c`), geographic bearings and standoff (`ae199e97`, `1d7b7e52`), interrupted projections
(`e4603090`), 3D clipping and tile maps.

### REVIEW-6 — Export, CLI, MCP and the custom element

**P1 · M · agent** · `packages/export` (+4,700), `packages/mcp` (+1,300), `packages/holochart`

Escaping in SVG, posters and PowerPoint files; which files and URLs the CLI and MCP server may read
or write; `<holo-chart>` connecting, disconnecting and changing figure while it starts.

### REVIEW-7 — Python

**P1 · M · agent** · `packages/holochart-py` (+10,600 lines)

Two-way sync and its failure cases, binary transport, publishing from Python, and the Streamlit,
Dash, marimo and Panel components, which CI doesn't test at all.

### REVIEW-8 — CI, tools, docs and repository weight

**P1 · M · agent** · `.github`, `tools/` (+19,700), `tests/`, `scripts/`, `apps/docs`

Workflow permissions and secrets on pull requests, checks that can't fail, raised size limits, and
changesets that miss a user-facing or breaking change. Decide what should not be in git: raw
benchmark output under `docs/perf/`, and the root `icon.jpg`.

---

## Epic REL: publish and leave alpha

### REL-1 — Update troika-three-text to 0.54

**P1 · S · agent** · Was: adversarial 11

three.js 0.187 support and an honest `three (latest)` job landed without it. The port is on
`wip/troika-054`: the `wrappedLines` patch applies to 0.54 as is.

- 0.54 converts each label's color from sRGB to linear in the batched-text shader when three's
  `ColorManagement` is on, so every label draws darker: 715 visual tests and a legend interaction test that
  looks for a glyph's exact color failed. Holochart
  can't turn color management off: three is the app's own copy. Patch the conversion out, or pass
  linear colors, and confirm against the baselines.
- `sync` now calls back with the error when a font can't be loaded. Reject on it in
  `text.ts`'s `startSync`, or a blocked font leaves text missing with no warning (the branch has
  this fix, its unit test and the `iife-text-csp.spec.ts` change).
- Other 0.54 changes to check: per-range styles (`styleRanges`), renamed font labels (`user` →
  `default`, `default` → `system`), `preloadFont`'s callback gaining `(info | null, error)`.
- Size, measured locally: the text engine chunk grows 1.27 kB and the 2D IIFE about 1.2 kB.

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
- Create a `docs-preview` environment with the same secrets.
- Run the two link checks in `deploy/sharing/` and `apps/docs/scripts/` against the live site.

---

## Epic PROOF: evidence for the claims

### PROOF-1 — Correct pages that are wrong today

**P0 · S · agent** · Was: V3-W2, V3-AG10, adversarial 9

- `why-holochart.md` and `from-plotly.md` say there is no SVG export and no tile maps; the first also
  says there is no Dash path. All three exist. `roadmap.md` has the same claims and lists finished
  work (PDF, SVG, tile maps, `<holo-chart>`) as still to come.
- The agent skill (`apps/docs/.vitepress/agent-skill.md`, `plugins/holochart/skills/`) tells agents
  tile maps are unsupported. Fix it and regenerate the copies.
- `README.md` says every Plotly chart family is covered. Six trace types are missing:
  `scatterternary`, `scattersmith`, `carpet`, `scattercarpet`, `contourcarpet` and `quiver`.
- "Accessible by default" needs a sentence saying no screen reader user has tested it.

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
whose baseline may only shrink) and the per-trace modules.

### SPLIT-2 — A small default script; families on demand

**P1 · L · agent** · Was: PL-B1, V2-G4

Core script plus family add-ons, `Holochart.preload()`, and an `-all` file for export and offline
notebooks. Add graph and tile-map add-ons, which script-tag users can't get today. **Done when** a
line chart loads at most two scripts and 70% of the original bytes.

### SPLIT-3 — Default font without a blocking fetch

**P1 · M · agent** · Was: PL-B2, PL-B3

Port the embedded Latin subset (about 9 kB) with full faces on demand, and the versioned asset URLs
that make long caching safe. **Done when** it adds at most 15 kB and works under a policy that blocks
font requests.

### SPLIT-4 — One import per chart type

**P1 · L · agent** · Was: PL-R2, PL-R5, PL-R8

`/core`, `/all` and a subpath per type, with validation in its own `/validate` entry. **Done when**
`/core` and `/scatter` together are at most 175 kB gzipped without three.js (the two attempts reached
195.5 kB and 234.9 kB), and the docs have a "Choosing an import" page.

### SPLIT-5 — Automatic loading

**P1 · M · agent** · Was: PL-R6, PL-R7, PL-P2

An `/auto` entry that loads what a figure needs, used by `<holo-chart>`, the Plotly entry and the
Python widget. Not started anywhere.

### SPLIT-6 — Modebar and annotations on demand

**P2 · S · agent** · Was: PL-R4

The only two components still always loaded. Drafts are in the last commit of `wip/performance-split`.

---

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

### PERF-4 — Page-load gate calibration

**P1 · S · agent** · Was: PL-M1, PL-M3

The gate may be noisy: two identical builds differed by 84 to 169 ms against a limit of 50 ms plus 10%.
Watch the hosted runs and tune it. Look into the playground's layout shift (0.737 in one run).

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

### PERF-6 — Draw only the visible part of a detailed map

**P1 · S · agent**

At `resolution: 50` a map draws the outlines of the whole world, however small its range. Each map of the
`geo/holes` example draws 60,000 to 107,000 line segments per layer and up to 80,000 filled triangles,
every frame. In CI's software renderer that example takes 41 to 48 of the 60 seconds a visual test
has, and on 2026-12-22 it timed out on #96. `geo/antimeridian` takes about 30.

Skip what is outside the view, for example by drawing only the countries whose bounds meet it. Don't
raise the timeout: the same work slows real pages down on weak GPUs.

**Done when** `geo/holes` takes under 20 seconds in CI, with the same pixels.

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

---

## Epic SHARE: sharing

Links that carry the whole chart need only the docs site (REL-7). Everything hosted waits for
decision 4.

### SHARE-1 — Write the hosted rendering page

**P1 · S · agent** · Was: V4-R1, V4-R4. Every service response links to `/guides/hosted-rendering`,
which was never written. Cover limits, settings and the one `docker run` line.

### SHARE-2 — Self-host container

**P1 · S · agent builds, owner picks the registry** · Was: V4-R4, V2-D3. `deploy/render/Dockerfile`
exists, but CI never builds it. Build and smoke-test it, then publish it.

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

Moved to [backlog-docs.md](backlog-docs.md), DOCS-1 and DOCS-2 included.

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
| V3-W1, W2, W3                     | PROOF-2, PROOF-1, PROOF-6                  |
| V3-S1, S4, Y1, P1, P3             | PERF-5, PERF-5, PROOF-4, REL-4, PROOF-2    |
| V3-AG4, AG6, AG7, AG9, AG10, AG11 | AGENT, PROOF-1                             |
| V3-AR4                            | LAND-1                                     |
| V4-L, V4-R, V4-F3                 | SHARE, REL-7, PROOF-5                      |
| V4-S1, S2, T1, T2                 | PROOF-5, PY-2                              |
| PL-M                              | PROOF-3, PERF-4                            |
| PL-B, PL-R, PL-P2                 | SPLIT                                      |
| PL-C1, C2, P1, B5                 | PERF-3, PERF-5                             |
| BW-08, BW-43 to BW-46             | LAND-1, LAND-2, REL-3                      |
| PC02, PC03, PC06                  | PROOF-1, PROOF-6, REL-3                    |
| PC09, PC14, PC15, PC16            | PROOF-3, PROOF-4, PROOF-2, PERF-1          |
| PC10, PC11                        | CHART-6                                    |
| PC13, PC24, PC25                  | CHART-11                                   |
| PC17, PC29                        | FRAME                                      |
| PC18, PC19, PC20                  | API-1, DOCS-2, REL-5                       |
| PC22, PC23, PC26, PC28            | CHART-9, CHART-3, CHART-7, SHARE-2         |
| BW-13, BW-39, BW-40               | LAND-2, REL-7, PERF-5                      |
| Adversarial 1 to 11               | LAND, REVIEW-1, REL, PROOF, PERF-1, DOCS-1 |
