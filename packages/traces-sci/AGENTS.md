# @mk7s/holochart-traces-sci

Scientific trace types: heatmap, contour, image, the polar subplot with scatterpolar and
barpolar, and the ternary subplot with scatterternary (which shares `src/polar/planar.ts` and the
scatterpolar view), and carpet plots: the grid (`src/carpet/`), and points on it (`src/scattercarpet/`, which takes
scatter's parts through `src/scatterpolar/defaults.ts`). Contours on a carpet (`src/contourcarpet/`)
take the contours of traces-stats and are placed by `src/carpet/place.ts`. They are in `carpetTraces`, not `sciTraces`,
because the script-tag build gives them a file of their own (`iifeFamilyAddonPlugin` in
`scripts/build/iife-split.ts` lists the modules it may hold). Smith charts (`src/smith/`, `src/scattersmith/`)
draw with the scatterpolar view as ternary does, and are in `smithTraces` for the same reason.

The drawing of carpets and of the ternary and Smith axes is in a `plot.ts` that loads on first use
(`renderer.ts`, `src/shared/lazy-component.ts`). What layout needs must stay outside `plot.ts`.

The general rules are in the [root AGENTS.md](../../AGENTS.md); the trace module contract is in
[ARCHITECTURE.md § Trace module contract](../../ARCHITECTURE.md#trace-module-contract).

## Tests

- Unit: `pnpm test packages/traces-sci` (colocated `*.test.ts`).
- Visual: `pnpm test:visual -g 'heatmap|contour|image|polar|ternary|smith|carpet'` over the examples of the families you changed.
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

## Public API

Everything `src/index.ts` exports is public and stable unless its TSDoc says `@experimental`
or `@internal` ([root AGENTS.md § Public API](../../AGENTS.md#public-api)). A new stable or
experimental export is also listed by name in `packages/holochart/src/exports-sci.ts`
(`exports-carpet.ts` and `exports-contourcarpet.ts` for carpets, `exports-smith.ts` for Smith charts). After any
export change run `pnpm api:report` and read the diff of `api-reports/holochart-traces-sci.api.md`.
