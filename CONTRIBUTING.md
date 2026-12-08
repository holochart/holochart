# Contributing to Holochart

Thanks for helping build Holochart. The project is in alpha (`0.1.0-alpha.0` is on npm; see the
[roadmap](https://mk7s.dev/holochart/roadmap)), so tooling and conventions are still settling. When this document and the code disagree, the code
wins; please fix the document in the same PR.

Background reading: [README.md](README.md), [ARCHITECTURE.md](ARCHITECTURE.md),
the [planning index](docs/planning/README.md), the ADRs in [docs/adr/](docs/adr/), and the release docs in
[docs/release/](docs/release/README.md).

Coding agents start at [AGENTS.md](AGENTS.md): which checks to run for which change, the files
not to edit by hand, and how parallel agents share the repository. Each package has its own
`AGENTS.md`.

Holochart is licensed under the [MIT License](LICENSE). By contributing, you agree that your
contributions are licensed under the same terms. Everyone taking part follows the
[Code of Conduct](CODE_OF_CONDUCT.md); report security problems privately as described in
[SECURITY.md](SECURITY.md), not in a public issue.

## Prerequisites and setup

| Tool     | Version                                                                          |
| -------- | -------------------------------------------------------------------------------- |
| Node     | 22 or newer (`.nvmrc` pins 22; Node 26 also works and is tested in CI)           |
| pnpm     | 11, pinned via `packageManager` (`pnpm@11.15.1`); install with `corepack enable` |
| Chromium | Playwright-managed, for visual tests                                             |

```sh
corepack enable
pnpm install
pnpm exec playwright install chromium
```

Shared dependency versions (TypeScript, three, Vite, Vitest, d3 libraries, etc.) live in the pnpm
catalog in `pnpm-workspace.yaml`. Reference them from a package with `"catalog:"` rather than
pinning a version locally.

## Command reference

Run everything from the repository root.

| Command                    | What it does                                                   |
| -------------------------- | -------------------------------------------------------------- |
| `pnpm dev`                 | Start the dev sandbox (`apps/sandbox`) with the example picker |
| `pnpm build`               | Build all workspaces via Turborepo (ESM + `.d.ts`, apps)       |
| `pnpm build:packages`      | Build only the published packages under `packages/`            |
| `pnpm typecheck`           | Type-check every workspace package                             |
| `pnpm typecheck:tooling`   | Type-check root configs and tests                              |
| `pnpm test`                | Run unit tests once (Vitest)                                   |
| `pnpm test:watch`          | Run unit tests in watch mode                                   |
| `pnpm test:coverage`       | Run unit tests with V8 coverage                                |
| `pnpm test:visual`         | Run Playwright visual regression over every example            |
| `pnpm test:visual -g <id>` | Run visual tests for matching example ids only                 |
| `pnpm test:visual:update`  | Rewrite visual baselines (same as `pnpm test:visual -u`)       |
| `pnpm test:visual:report`  | Summarize the last visual run: pixelmatch vs exact diffs       |
| `pnpm test:bundle`         | Build `@mk7s/holochart` and smoke-test its IIFE in Chromium    |
| `pnpm size`                | Build packages and check bundle-size budgets (size-limit)      |
| `pnpm api:report`          | Build packages and regenerate the API reports (`api-reports/`) |
| `pnpm api:check`           | Build packages and fail if an API report is out of date        |
| `pnpm changeset`           | Add a changeset for a user-facing change                       |
| `pnpm lint`                | Run ESLint                                                     |
| `pnpm format`              | Format the repo with Prettier                                  |
| `pnpm format:check`        | Check formatting without writing                               |

The Playwright suites run on headless Chromium with software GL. `pnpm test:interaction` runs the
interaction scenarios and the leak test (`tests/interaction/leak.spec.ts`; `LEAK_CYCLES=10`
shortens it). To run the interaction or bundle suite on another engine, install it with
`pnpm exec playwright install firefox webkit` and set `HOLOCHART_BROWSER=firefox` or `=webkit`;
CI does that nightly. See [docs/release/browser-support.md](docs/release/browser-support.md).

## Repository layout

```
packages/        Published libraries (@mk7s/holochart and @mk7s/holochart-*)
  core/          Figure model, schema system, validation, defaults, update planner
  render/        three.js layer: renderer, viewports, GPU primitives, picking
  runtime/       createChart, register, pipeline orchestration (ADR-019)
  components/    Axes, legend, colorbar, annotations, shapes, hover labels, modebar
  traces-basic/  scatter, bar, pie, table
  themes/        Templates, palettes, colorscales
  express/       Express API (hx.scatter(data, …)): tables to figures, facets, frames
  holochart/     Full bundle
apps/sandbox/    Vite dev sandbox (pnpm dev)
apps/docs/       Docs site (VitePress), served at mk7s.dev/holochart/
examples/        Canonical examples: sandbox, docs, gallery, and visual tests
  _lib/          Example contract (types.ts), seeded RNG (rng.ts), helpers
  _dev/          Primitive-level dev examples
tests/visual/    Playwright visual regression harness and baselines
tests/bundle/    IIFE smoke test and bundle-size entries (size-limit)
tests/property/  fast-check seeding for the unit suite (Vitest setup file)
tools/           Internal tooling (schema-gen, ...)
deploy/          Docs proxy for mk7s.dev (Cloudflare)
docs/adr/        Architecture Decision Records
docs/release/    Versioning policy, bundle size, release process, docs hosting
api-reports/     Exports and stability tags of every package, generated (pnpm api:report)
docs/planning/   Planning index (README.md); earlier plans in archive/
backlogv*.md     The current backlogs (the planning index says which wins)
```

Workspace packages resolve to each other's TypeScript sources through the `source` export
condition, so you never need to build a dependency before using it in the sandbox, tests, or
scripts. Node scripts run with native type stripping: `node --conditions=source path/to/script.ts`.

## Examples and the sandbox

Every example is a single source of truth: it appears in the sandbox, will be embedded in the docs
and gallery, and is a visual regression test.

An example lives at `examples/<category>/.../<slug>.ts` and exports:

- `meta`: `{ title, description, tags, testTolerance?, testTileTolerance?, size? }`
- `run(el)`: renders into `el` and returns `{ ready?, renderer?, dispose }`

The contract is defined in [examples/\_lib/types.ts](examples/_lib/types.ts). Rules:

- `dispose()` must free everything the example created (geometries, materials, textures,
  renderer, listeners).
- Resolve `ready` once the frame is final (for example after async text glyphs load), so the
  visual test captures the right frame.
- Use the seeded RNG from `examples/_lib/rng.ts`, never `Math.random()`, so output is
  deterministic.
- Tag an example `no-visual-test` only if it cannot be made deterministic.

Run `pnpm dev` and pick an example, or open it directly with `?example=_dev/hello-cube`. The
sandbox shows a stats overlay (FPS, draw calls, triangles, geometries, textures from
`renderer.info`) and has DPR and light/dark toggles. Add `&test=1` to render in test mode, the
same way the visual harness does.

## Testing

### Bundle growth

New trace families ship as opt-in packages or lazy chunks. Keep schemas, defaults and small
registration facades available synchronously; load substantial calc/view code when its family
is used. Add a size entry and measured budget for every new package or shipped subpath/chunk.
`pnpm size` requires a whole-package entry and budget for every newly published workspace
package. It also measures full initial ESM against 97% of its ordinary budget, preserving at
least 3% working room (C9). Keep the deferred code measured too.
Preserve `chart.ready`, update/export readiness, cancellation and native/fallback output parity
when adding lazy or worker boundaries. Use the package export map for shared helpers; worker
artifacts must stay self-contained and free of render-side dependencies.

The default full ESM bundle must retain at least 3% working room before a v2 minor ships.
Find savings before raising budgets. Every limit change needs a measured cause in
`tests/bundle/size/policy.ts`; the 560 kB ceiling changes only through an ADR. See
[Bundle sizes](docs/release/bundle-size.md) and Track C9 in `backlogv2.md`.

### Unit tests

Vitest runs `*.test.ts` files colocated with sources under `packages/*/src` and `tools/*/src`,
plus repo-tooling tests under `tests/` (lint rules, visual-diff helpers, property seeding).
Keep data-pipeline code (validation, defaults, calc, layout) pure so it can be tested without a
GPU. `fast-check` is available for property-based tests (see below).

`pnpm test:coverage` enforces 90% coverage for `packages/core` (lines, functions, branches,
statements); the trace-calc threshold (85%) is still planned.

### Property tests

Properties (`fc.assert(fc.property(…))`) are seeded by the Vitest setup file
[`tests/property/setup.ts`](tests/property/setup.ts), so every run can be replayed:

| Where                            | Seed                                                                                               |
| -------------------------------- | -------------------------------------------------------------------------------------------------- |
| Local `pnpm test`                | A fresh random seed per test                                                                       |
| PR and `main` CI                 | `FC_SEED` = the commit SHA: the same commit always runs the same cases                             |
| Nightly (`property-nightly.yml`) | Random per test and per repetition, 25 runs of every property-test file (`--repeats 24`), 4 shards |

A property that passes its own `seed` keeps it. When a property fails, its error ends with the
seed, the counterexample path, and the command that replays it, for example:

```text
fast-check seed: -684789228, path: "6:1:0:2"
Replay: FC_SEED=-684789228 FC_PATH=6:1:0:2 pnpm test packages/core/src/x.test.ts -t '^suite > test$'
Replay the whole run (search + shrink): FC_SEED=-684789228 pnpm test packages/core/src/x.test.ts -t '^suite > test$'
```

A test that fails another way after running a property (most often a timeout) prints its seed
and replay command to stderr. The variables:

- `FC_SEED`: a 32-bit integer (as printed) or a commit SHA (its first 8 hex digits). Replays a CI
  failure with `FC_SEED=<sha>`.
- `FC_PATH`: jumps straight to the shrunk counterexample (needs `FC_SEED`; keep the `-t` filter,
  since a path belongs to one property).

To explore more cases locally, repeat tests with fresh seeds, e.g.
`pnpm test packages/core/src/__testing__/schema-properties.test.ts --repeats 49`. The nightly
workflow can also be started by hand (Actions → Property tests (nightly) → Run workflow) with a
different `repeats` count. When a property finds a bug, fix it and add the counterexample as a
plain regression test next to the property (see "regressions found by the E20.2 properties" in
`packages/core/src/__testing__/schema-properties.test.ts`).

### Visual regression tests

`pnpm test:visual` renders every example in Chromium with SwiftShader (software GL, for
deterministic output) and compares it with `tests/visual/__baselines__/<id>.png`. Two limits
apply: the fraction of differing pixels over the whole image (`meta.testTolerance`, default
0.1%), and the differing pixels in every 32 px window (`meta.testTileTolerance`, default 16 of
1,024), so a moved title or label fails although it changes few pixels overall. Both are
fractions: write `testTileTolerance: 96 / 1024` to allow 96 px in a window, not `96`. DOM-drawn
parts (hover labels, menus, sliders) are exempt from the window limit: their text is rasterized
by the OS, whose fonts differ between macOS and CI. On failure, look at:

- `tests/visual/__actual__/`: what was rendered
- `tests/visual/__diff__/`: pixel diffs
- `playwright-report/`: the Playwright HTML report (`pnpm exec playwright show-report`)

Tests gate on the pixelmatch count only. Each compared example also records the **exact diff**:
pixels whose RGBA differs at all and the largest channel delta (plan E20.9). You'll find it in
the `diff` annotation in the HTML report, in `pnpm test:visual:report`, and in the CI job
summary. A non-zero exact diff inside tolerance means the baseline is no longer bit-exact.

**Exact diffs after geometry changes.** SwiftShader rasterizes in fixed point. Moving the corners
of a quad (a tighter margin around a marker, another join offset on a line) shifts the
coordinates the fragment shader interpolates by less than one fixed-point step, even where the
shape on screen is the same, and anti-aliased edges and translucent overlaps then round to a
neighboring 8-bit level. So a change to quad geometry gives an exact diff while the pixelmatch
count stays at 0 or far inside the tolerance:

- markers: 1 to 3 levels on edge pixels, up to about 30 where many translucent markers overlap
  (`docs/spikes/a-markers.md`, "Pixels");
- lines: many edge pixels, some by a lot (the `gl_FragCoord` and join-offset changes of PR #4
  moved 13,000 to 18,000 pixels by up to 242 levels in `_dev/lines-*` and `_dev/viewports-grid`).

Treat it as noise when it stays on the edges of the primitive you changed and does not grow with
the size of your change (in the marker spike a 0.75 px margin changed 1,805 pixels, 0.95 px
changed 34,067, and 1.0 px none). A diff inside a fill, one that grows with the change, or one
that raises the pixelmatch count is a rendering change: look at the diff image. Either way,
refresh the baselines of the examples concerned in the same PR, so the next change is compared
with a bit-exact baseline.

When a rendering change is intentional, update baselines with `pnpm test:visual:update` (or
`pnpm test:visual -u -g <id>` for one example) and commit the new PNGs. Baseline changes are
reviewed in the PR like code. An update rewrites a baseline only when its pixelmatch count is
above 0, so that unrelated PNGs stay as they are. To make a baseline bit-exact again after an
exact-only diff, delete the PNG first; the update then writes it anew.

If an example differs between macOS and CI where room is kept for text (the end of a bar with an
outside label, for instance), check which font the layout measured with. Until the built-in font
has loaded, the canvas measures with the OS fallback of the font's family list, and what a trace
measured at its first calc is not measured again when the font arrives. That is how
`demos/openrouter/categories` differs (see its `meta`).

CI runs visual tests in the pinned container `mcr.microsoft.com/playwright:v1.65.1-noble`. If your
local baselines differ from CI (different OS or CPU architecture), take the CI rendering instead:
download the `visual-diff-report` artifact of the failed run and copy the PNGs from its
`tests/visual/__actual__/` into `tests/visual/__baselines__/`. Alternatively, regenerate them in
that container from a separate clone (installing there replaces `node_modules` with Linux
binaries):

```sh
docker run --rm -v "$PWD":/work -w /work mcr.microsoft.com/playwright:v1.65.1-noble \
  bash -lc "corepack enable && pnpm install --frozen-lockfile && pnpm test:visual:update"
```

For some examples only, append a pattern that matches their ids, for instance
`pnpm test:visual:update -g '_dev/(lines-|viewports-grid)'`, after deleting their PNGs if the
diff is exact-only.

Upgrade the exact `@playwright/test` pin and the Playwright images in `ci.yml` and
`browsers-nightly.yml` in the same PR. Run the visual suite in the new image and review any
baseline changes. Dependabot leaves this coupled upgrade to a manual PR.

## Code conventions

### TypeScript

- TypeScript 6.0, `strict`, plus `noUncheckedIndexedAccess` and `noImplicitOverride`.
- `verbatimModuleSyntax`: use `import type` for type-only imports.
- `erasableSyntaxOnly`: no `enum`, no `namespace`, no constructor parameter properties. Use
  union types or `as const` objects instead of enums.
- Relative imports include the `.ts` extension (`import { x } from './scale.ts'`). The build
  rewrites them to `.js`. See [ADR-013](docs/adr/013-ts-import-extensions-native-type-stripping.md).
- Shaders are GLSL3 written as TypeScript template-string modules named `*.glsl.ts` and tagged
  `/* glsl */`, so no loader is needed anywhere. See
  [ADR-014](docs/adr/014-glsl-as-typescript-template-modules.md).
- Attributes are declared once in the schema; types, validation, defaults, and docs derive from it.
- Attribute names: an attribute that exists in Plotly.js keeps Plotly's name verbatim
  (`showticklabels`, `paper_bgcolor`), with no camelCase alias. Attributes and options that exist
  only in Holochart are camelCase (`styleRules`, `sharedRenderer`, Express options). The
  exception is the 3D material, lighting and scene attributes (`castshadow`, `sheencolor`,
  `autorotate`), which are lower case like the Plotly attributes they sit beside.
  Do not hand-write parallel types for schema attributes.

### Public API and stability tags

Everything a package exports from `src/index.ts` is public API, and stable unless its TSDoc says
otherwise ([docs/release/versioning.md](docs/release/versioning.md#stability-tags)):

- `@experimental`: plugin-facing or provisional exports that may still change in a minor release.
- `@internal`: not API. On an export, it marks plumbing that is only there for another Holochart
  package: it stays exported from its package, is not exported by `@mk7s/holochart` and is hidden
  from the API reference. On a member of a class or an interface, it is left out of the published
  declarations.

`@mk7s/holochart` lists its exports by name (`packages/holochart/src/exports.ts`,
`exports-3d.ts`). A new stable or experimental export of core, the runtime, components or a trace
package has to be added there; `pnpm api:check` fails until it is.

The exports of every package and their tags are recorded in `api-reports/`. If your change adds,
removes or changes an export, run `pnpm api:report` and commit the updated reports with it; CI
fails when they are out of date. Read the diff first: it is the list of what you are about to
make public. See [api-reports/README.md](api-reports/README.md).

### GPU-native primitives

Never create one three.js object per data point. Markers, lines, bars, and cells use instanced or
batched primitives from `@mk7s/holochart-render`. The local ESLint rule
`holochart/no-per-point-objects` flags `new Mesh(`, `new Sprite(`, `new Points(`, or `new Line(`
inside loops or `.forEach`/`.map` callbacks in `packages/*/src`. If you believe a case is a false
positive, disable it on that line with a comment explaining why.

### Lint and formatting

ESLint 10 flat config (ESLint recommended, typescript-eslint recommended, eslint-config-prettier,
plus the local rule above) and Prettier 3 (single quotes, 100-column width, trailing commas). Run
`pnpm lint` and `pnpm format` before pushing; CI runs `pnpm format:check`.

## Branching and commits

- Trunk-based development on `main`. Keep branches short-lived and named `<type>/<short-desc>`,
  for example `feat/scatter-markers` or `fix/axis-ticks`. Milestone integration branches such as
  `m0/foundation` may exist.
- PRs are squash-merged, so the PR title becomes the commit message on `main`.
- Use [Conventional Commits](https://www.conventionalcommits.org/) for PR titles (and ideally for
  your commits):
  - Types: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`, `ci`, `chore`
  - Scope: the package name without the prefix, e.g. `feat(render): add instanced marker primitive`,
    `fix(core): coerce date strings`
  - Breaking changes: `feat(core)!: ...` or a `BREAKING CHANGE:` footer

### Changesets

Every user-facing change to a published `@mk7s/holochart*` package needs a changeset: run
`pnpm changeset`, pick the affected packages and the bump type, write a short summary for users,
and commit the generated `.changeset/*.md` file with your PR. Internal-only changes (tests, CI,
tooling, sandbox, docs site) don't need one.

- Bump types follow [docs/release/versioning.md](docs/release/versioning.md). Before 1.0, a
  breaking change is a `minor`; say "BREAKING:" at the start of the summary and add a migration
  note. Deprecations are `minor` too.
- All published packages share one version (a `fixed` group), so picking the package you changed
  is enough; the others follow.
- Releases happen through a "Version Packages" PR that a maintainer merges; see
  [docs/release/releasing.md](docs/release/releasing.md).

## Pull requests

1. Branch from `main`, keep the PR focused, and link the plan story it implements (e.g. `E2.4`).
2. Fill in the [PR template](.github/pull_request_template.md).
3. Make sure all required status checks pass.
4. Get an approving review, then squash-merge.

### Stacked PRs

Prefer PRs against `main`. Stack a PR on another PR's branch only when it truly depends on
unmerged work, and say so at the top of the description ("Stacked on #12").

The repository has "Automatically delete head branches" turned on: when a PR merges, its branch is
deleted and GitHub retargets any PR based on it to the merged PR's base. To land a stack safely:

1. **Merge bottom-up.** Merge the PR closest to `main` first. Never merge a PR whose base is still
   another PR's branch: its commits land on that branch, not on `main` (that is how #3, #4 and #5
   missed `main` until #6).
2. **Wait for the retarget.** After each merge, check that the next PR's base now reads `main`
   (and rebase it if GitHub reports conflicts) before merging it. Re-run CI if needed.
3. Repeat up the stack. If a base branch was deleted before its dependents were retargeted (for
   example, it was deleted by hand), change the dependent PR's base to `main` yourself.

Squash-merging means each PR in a stack lands as its own commit, so rebase the rest of the stack on
`main` after each merge if its diff still shows the lower PR's commits.

### Required status checks

Defined in `.github/workflows/ci.yml`:

| Check               | What it runs                                                                  |
| ------------------- | ----------------------------------------------------------------------------- |
| `lint`              | ESLint and `prettier --check`                                                 |
| `typecheck`         | `tsc` across the workspace                                                    |
| `unit`              | Vitest with coverage artifact, on Node 22 and Node 26                         |
| `build`             | Package builds, on Node 22 and Node 26                                        |
| `visual`            | Playwright visual tests in the pinned container; diff report uploaded on fail |
| `bundle smoke test` | Builds the IIFE and loads it in headless Chromium                             |
| `bundle size`       | `pnpm size` budgets; report in the job summary and a PR comment               |
| `docs build`        | Builds the docs site (`apps/docs`)                                            |

Also run, not required yet: `three (min)` (typecheck + unit tests against the lowest supported
three.js) and `three (latest)` (canary against the newest three.js; never fails the workflow).
Make `bundle size`, `docs build` and `three (min)` required once they have been green on `main`.

Planned but not active yet: benchmarks (`apps/bench`) and Turborepo remote caching
(`TURBO_TOKEN`/`TURBO_TEAM` secrets).

Other workflows: `release.yml` (version PR and npm publish, see
[docs/release/releasing.md](docs/release/releasing.md)) and `docs.yml` (deploys the docs site, see
[docs/release/docs-hosting.md](docs/release/docs-hosting.md)).

### Review checklist

Authors should self-review against this list; reviewers check it too.

- [ ] PR title follows Conventional Commits with the right scope.
- [ ] Tests added or updated: unit tests for pure logic, examples for anything visual.
- [ ] Visual baseline changes are intentional and have been reviewed image by image.
- [ ] No per-point object allocation; data-sized work uses instanced/batched primitives and typed
      arrays.
- [ ] `dispose()` frees all GPU resources (geometries, materials, textures, render targets) and
      listeners.
- [ ] The schema is the source of truth for any new or changed attribute.
- [ ] Docs updated; architectural changes come with a new or updated ADR in `docs/adr/`.
- [ ] Bundle size considered (new dependencies justified, tree-shakeable, `three` stays a peer). A
      changed budget has a ledger line naming its cause, and the full ESM bundle stays under its
      ceiling ([budget policy](docs/release/bundle-size.md#budget-policy)).
- [ ] Accessibility considered (DOM mirror, keyboard, contrast) where the change is user-facing.
- [ ] Changeset added for user-facing changes to published packages.
