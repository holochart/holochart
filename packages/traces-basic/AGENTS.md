# @mk7s/holochart-traces-basic

Basic trace types: `scatter` (lines, markers, areas, streaming append), `bar`, `pie`, `table` and `quiver` (arrows for a vector field), plus shared helpers other trace packages build on (`src/shared/`) and the scatter calc worker.

The general rules are in the [root AGENTS.md](../../AGENTS.md); the trace module contract is in
[ARCHITECTURE.md § Trace module contract](../../ARCHITECTURE.md#trace-module-contract).

## Tests

- Unit: `pnpm test packages/traces-basic` (colocated `*.test.ts`).
- Visual: `pnpm test:visual -g 'scatter|line|bar|pie|table|area|quiver'` over the examples of the families you changed.
- Interaction (hover, selection, drag): `pnpm test:interaction`.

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
- Other trace packages import `src/shared/`: a change there needs their tests too.

## Public API

Everything `src/index.ts` exports is public and stable unless its TSDoc says `@experimental`
or `@internal` ([root AGENTS.md § Public API](../../AGENTS.md#public-api)). A new stable or
experimental export is also listed by name in `packages/holochart/src/exports-basic.ts`. After any
export change run `pnpm api:report` and read the diff of
`api-reports/holochart-traces-basic.api.md`.
