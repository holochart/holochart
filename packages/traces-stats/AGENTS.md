# @mk7s/holochart-traces-stats

Statistical trace types: histogram, histogram2d and its contour, box, violin, strip, beeswarm, ridgeline, horizon, splom, parcoords, parcats and the distributions helpers, with a calc worker (`./calc-worker.js`).

The general rules are in the [root AGENTS.md](../../AGENTS.md); the trace module contract is in
[ARCHITECTURE.md § Trace module contract](../../ARCHITECTURE.md#trace-module-contract).

## Tests

- Unit: `pnpm test packages/traces-stats` (colocated `*.test.ts`).
- Visual: `pnpm test:visual -g 'histogram|box|violin|strip|beeswarm|ridgeline|horizon|splom|parcoords|parcats'` over the examples of the families you changed.
- Interaction (hover, selection, drag): `pnpm test:interaction`.
- Worker parity: `tests/runtime/native-calc-pool.stats.test.ts`.

## Rules

- The schema in each family's `attributes.ts` is the source of truth. `src/generated/` is
  written from it: run `pnpm --filter @mk7s/holochart-schema-gen gen`, never edit it.
- `calc` is pure and runs without a GPU (and, for families with a worker, in the worker). Calc
  modules (`calc*.ts`) have an 85% coverage threshold.
- Draw through `@mk7s/holochart-render`'s instanced or batched primitives: never one three.js
  object per point (ESLint `holochart/no-per-point-objects`).
- Keep schema, defaults and registration synchronous and load the plot code lazily, so a figure
  that doesn't use a family doesn't pay for it ([CONTRIBUTING.md § Bundle growth](../../CONTRIBUTING.md#bundle-growth)).
- A new trace type comes with an example under `examples/<type>/` (it is also its visual test),
  a docs page, a size entry, and an entry in `packages/holochart`. `pnpm create:trace` scaffolds a
  package with all of these.
- `tests/architecture/stats-view-boundary.test.ts` keeps contour, parcoords and parcats plot code out of the eager bundle; `worker-scale-boundary.test.ts` keeps `calc-worker.js` free of registration code and imports.

## Public API

Everything `src/index.ts` exports is public and stable unless its TSDoc says `@experimental`
or `@internal` ([root AGENTS.md § Public API](../../AGENTS.md#public-api)). A new stable or
experimental export is also listed by name in `packages/holochart/src/exports.ts` (or
`exports-3d.ts`). After any export change run `pnpm api:report` and read the diff of
`api-reports/holochart-traces-stats.api.md`.
