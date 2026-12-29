# Working on Holochart as a coding agent

This file is for agents (and people) making changes to this repository. It is short on purpose:
it says where things are and which command to run, and links to
[CONTRIBUTING.md](CONTRIBUTING.md) and [ARCHITECTURE.md](ARCHITECTURE.md) for the rest. Each
package has its own `AGENTS.md` with what it owns, its tests and its public-API rules.

## Before you start

- **Node 22 or newer** (`.nvmrc` pins 22) and **pnpm 11** (`packageManager`: `pnpm@11.15.1`, via
  `corepack enable`). Setup: [CONTRIBUTING.md § Prerequisites](CONTRIBUTING.md#prerequisites-and-setup).
- **The current plan** is [backlog.md](backlog.md), and [backlog-docs.md](backlog-docs.md) for the
  docs site. Read the rules in backlog.md before you pick up work, and don't create another
  backlog. Files under `docs/legacy/` are history: don't take an open checkbox there as work to do.
- **How the code fits together:** [ARCHITECTURE.md](ARCHITECTURE.md) (figure model, pipeline,
  trace module contract, ADR index under `docs/adr/`).

## Package map

All published packages share one version. Workspace packages import each other's TypeScript
sources through the `source` export condition, so nothing needs building first for tests,
the sandbox or `node --conditions=source script.ts`.

| Package                     | Owns                                                                          |
| --------------------------- | ----------------------------------------------------------------------------- |
| `packages/core`             | Figure model, attribute schema, validation, defaults, diff/update plan        |
| `packages/render`           | three.js renderer, viewports, GPU primitives, picking, built-in fonts         |
| `packages/runtime`          | `createChart`, the pipeline, update API, events, trace/component contracts    |
| `packages/components`       | Axes, legend, colorbar, annotations, shapes, hover labels, modebar, …         |
| `packages/themes`           | Templates, palettes, colorscales                                              |
| `packages/locales`          | Locale modules (UI strings, number and date formats)                          |
| `packages/express`          | `hx.scatter(data, …)`: tables to figures, facets, frames                      |
| `packages/traces-*`         | Trace families: basic, stats, sci, finance, hier, geo, graph, map, 3d         |
| `packages/holochart`        | `@mk7s/holochart`: the full bundle, subpath entries, IIFE builds              |
| `packages/export`           | Headless export for Node and the `holochart` CLI                              |
| `packages/mcp`              | MCP server for chart generation, validation, sharing, and rendering           |
| `packages/holochart-py`     | The Python package (`pip install holochart-py`), its widget and bridges       |
| `apps/sandbox`, `apps/docs` | Dev sandbox (`pnpm dev`) and the docs site (`pnpm docs`)                      |
| `examples/`                 | One source for the sandbox, docs, gallery and visual tests                    |
| `deploy/`                   | Docs proxy, sharing service, and hosting configuration                        |
| `docs/`                     | Architecture decisions and release runbooks                                   |
| `api-reports/`              | Generated snapshots of public package exports                                 |
| `tools/`                    | schema-gen, api-report, gallery-gen, geo-data, bench, the trace scaffold      |
| `tests/`                    | Browser suites (visual, interaction, bundle, package, a11y) and tooling tests |

## Which checks to run

Start with `pnpm verify`. It looks at what your branch changed (against `main`, plus uncommitted
files), runs typecheck, lint and the unit tests of the packages concerned, and prints the browser
suites the change also needs, with their commands. `pnpm verify --base <ref>` compares with
another ref; `--dry-run` only prints the plan.

What triggers what, if you'd rather pick by hand (full list:
[CONTRIBUTING.md § Command reference](CONTRIBUTING.md#command-reference)):

| You changed                                                   | Run                                                                |
| ------------------------------------------------------------- | ------------------------------------------------------------------ |
| Any TypeScript                                                | `pnpm typecheck`, `pnpm lint`, `pnpm test <path>`                  |
| Root configs or `tests/`                                      | `pnpm typecheck:tooling`                                           |
| Anything drawn (render, traces, components, themes, examples) | `pnpm test:visual -g <example id>`                                 |
| Interaction, events, hover, the modebar                       | `pnpm test:interaction`                                            |
| Tile maps (`packages/traces-map`)                             | `pnpm test:maps`                                                   |
| An export of a published package                              | `pnpm api:report`, then read and commit `api-reports/`             |
| Shipped code size (new code paths, dependencies)              | `pnpm size`                                                        |
| `packages/holochart` entries or the IIFE                      | `pnpm test:bundle`                                                 |
| `package.json` of a published package                         | `pnpm lint:package`, `pnpm test:package`                           |
| The attribute schema                                          | `pnpm --filter @mk7s/holochart-schema-gen gen`, `pnpm lint:config` |
| The schema, colorscales or marker symbols                     | `pnpm --filter @mk7s/holochart-docs gen:compat`, `gen:galleries`   |
| Docs pages                                                    | `pnpm --filter @mk7s/holochart-docs lint:pages`                    |
| `deploy/render/Dockerfile`                                    | `docker build`, then `deploy/render/smoke-container.mjs`           |
| `.binder/Dockerfile`                                          | `docker build -f .binder/Dockerfile .`                             |
| `packages/holochart-py`                                       | `pytest` in that package (see its `AGENTS.md`)                     |
| Everything, before a PR                                       | `pnpm format:check` too: CI runs it                                |

`pnpm build` uses Turborepo. If it fails with "Exec format error", the `pnpm` on your PATH is a
script without a shebang that only a shell can run; build with
`pnpm -r --filter './packages/*' run build` instead (`pnpm verify` runs its steps through a shell).
Some unit tests read built output (`dist/`): build before running them in a fresh worktree.

### Known-flaky tests

[tests/known-flaky.ts](tests/known-flaky.ts) lists tests that fail for reasons outside the change
under test (timeouts under load, mostly). Vitest retries them; both runners mark a failure of one
as known flaky in their output. Don't chase a failure that is marked so: re-run that file alone.
Add an entry only with a reason and a way to tell it apart from a real failure; remove it when
fixed.

## Files you must not edit by hand

Change the source and regenerate instead:

| Files                                                               | Regenerate with                                                   |
| ------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `packages/*/src/generated/`                                         | `pnpm --filter @mk7s/holochart-schema-gen gen`                    |
| `packages/render/src/fonts/generated/`                              | `node scripts/fonts/generate-default-fonts.ts`                    |
| `packages/render/src/fonts/latin-*`, `fonts/holochart-latin-*.otf`  | `python3 scripts/fonts/generate-latin-subsets.py`                 |
| `packages/traces-geo/src/basemap/generated/`                        | `pnpm --filter @mk7s/holochart-geo-data build`                    |
| `api-reports/`                                                      | `pnpm api:report`                                                 |
| `apps/docs/public/gallery/` (thumbnails, manifest)                  | `pnpm gallery`                                                    |
| `apps/docs/reference/attributes/`, `reference/api/` (gitignored)    | `pnpm --filter @mk7s/holochart-docs gen`                          |
| `docs/perf/gpu-benchmarks.{md,json}` and other `docs/perf/` results | Measured runs by a maintainer: never write benchmark output there |
| `tests/visual/__baselines__/`                                       | `pnpm test:visual:update` on Linux (below)                        |
| `CHANGELOG.md` files                                                | Changesets, at release                                            |

## Changesets

A user-facing change to a published `@mk7s/holochart*` package needs a changeset
(`pnpm changeset`); tests, CI, tooling, the sandbox and the docs site don't. Before 1.0 a
breaking change is a `minor` whose summary starts with "BREAKING:". Details:
[CONTRIBUTING.md § Changesets](CONTRIBUTING.md#changesets).

## Bundle budget

Every published package and shipped subpath or chunk has a size entry and a measured budget in
`tests/bundle/size/`. The full ESM bundle keeps at least 3% working room under its budget, and the
560 kB ceiling changes only through an ADR. Find savings before raising a limit; a raised limit
needs a measured cause in `tests/bundle/size/policy.ts` and the maintainer's agreement. Details:
[CONTRIBUTING.md § Bundle growth](CONTRIBUTING.md#bundle-growth) and
[docs/release/bundle-size.md](docs/release/bundle-size.md).

## Visual baselines

Baselines are rendered on Linux in `mcr.microsoft.com/playwright:v1.65.1-noble`. A baseline made
on macOS or another CPU differs from CI: take CI's rendering (the `visual-diff-report` artifact's
`tests/visual/__actual__/`) or regenerate in that container. Update only the examples your change
affects (`pnpm test:visual:update -g <id>`) and commit the PNGs with the change. The whole
procedure, and how to read exact diffs: [CONTRIBUTING.md § Visual regression tests](CONTRIBUTING.md#visual-regression-tests).

## Public API

Everything exported from a package's `src/index.ts` is public and stable unless its TSDoc says
`@experimental` or `@internal`. A new export of core, the runtime, components or a trace package
is also added by name to `packages/holochart/src/exports-core.ts`, or to its family's list
(`exports-basic.ts`, `-stats`, `-sci`, `-finance`, `-hier`, `-express`, `-3d`). Then run
`pnpm api:report` and read the diff. See [CONTRIBUTING.md § Public API](CONTRIBUTING.md#public-api-and-stability-tags).

## Pull requests

- **One story per pull request, against `main`.** Don't stack a branch on another unmerged branch:
  wait for that one to merge, or pick a story that doesn't depend on it.
- **Keep it small enough to review.** The `pull request size` check fails above 2,500 changed lines,
  not counting generated files, lockfiles and baselines. Split the work, or ask the maintainer for
  the `large-pr-ok` label. Don't add the label yourself. `node scripts/pr-size.ts` counts your
  commits before you push.

## Several agents at once: waves and worktrees

Work can run in waves of up to four agents. Items in one wave don't touch the same files; pick them
from [backlog.md](backlog.md) in its order of work.

- **One worktree per agent**, under `.claude/worktrees/<name>` on its own branch
  (`git worktree add .claude/worktrees/<name> -b <branch>`). Never work in another agent's
  worktree or in the main checkout while someone else's uncommitted work is there.
- **Install offline** in a new worktree: `pnpm install --frozen-lockfile --offline`.
- **Shared state** is git's: the branches and the stash stack. Don't use bare `git stash`;
  commit a WIP instead. Write logs and temporary files outside the repository.
- **Generated files conflict.** Regenerate `api-reports/`, `src/generated/` and the size report
  after merging the wave's branches, not in each branch.
- **Clean up when a branch is merged or abandoned:**

  ```sh
  git worktree remove .claude/worktrees/<name>   # refuses if there are uncommitted changes
  git branch -d <branch>                          # -D only if you meant to drop its commits
  git worktree prune                              # forgets worktrees whose folder is gone
  git worktree list                               # check: nothing stale left
  ```

  A worktree that still holds unmerged commits stays until someone decides about them. Leave it
  and say so; don't delete it.

`.claude/worktrees/` is ignored by git, ESLint, Prettier, the docs build and its watcher, so a
worktree's files never show up in another checkout's checks or searches.

## When you're done

- `pnpm verify` is green and you ran the browser suites it printed.
- A changeset, updated API reports and baselines are committed with the change if it needs them.
- The docs say what is now true: see [Docs to touch](apps/docs/AGENTS.md#docs-to-touch).
- The story in [backlog.md](backlog.md) or [backlog-docs.md](backlog-docs.md) is deleted if it is
  finished, or cut down to what is left.
- Commit messages and PR titles follow [Conventional Commits](CONTRIBUTING.md#branching-and-commits).
