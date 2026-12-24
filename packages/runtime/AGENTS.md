# @mk7s/holochart-runtime

`createChart` and the chart lifecycle: the pipeline that runs defaults, calc, layout and draw
(`src/pipeline/`), the update API (`react`, `restyle`, `relayout`, …), events, animation,
interaction (`src/fx/`), accessibility, export (PNG, SVG, PDF), workers, and the trace-render and
component contracts ([ADR-019](../../docs/adr/019-runtime-package.md)). Subpath entries:
`./worker`, `./view`.

General rules: [root AGENTS.md](../../AGENTS.md). Background:
[ARCHITECTURE.md § Rendering pipeline](../../ARCHITECTURE.md#rendering-pipeline).

## Tests

- Unit: `pnpm test packages/runtime` and `tests/runtime/`; 90% coverage threshold, checked per
  file under `pipeline/`, `worker/`, `contracts/` and `fx/interactions/`.
- The interaction code loads after the first frame. A unit test that fires pointer events awaits
  `preloadInteractions()` (`src/__testing__/interaction.ts`) first.
- Interaction and leaks: `pnpm test:interaction`.
- Visual: `pnpm test:visual` over the examples your change touches.

## Rules

- No file under `src/` grows past 800 lines (`tests/architecture/runtime-file-size.test.ts`):
  split into modules first.
- `chart.ready`, update and export readiness, and cancellation must keep working across lazy and
  worker boundaries.
- The contracts in `src/contracts.ts` are `@experimental` until the plugin API is frozen; a change
  there touches every trace package.

## Public API

Everything `src/index.ts` exports is public and stable unless its TSDoc says `@experimental`
or `@internal` ([root AGENTS.md § Public API](../../AGENTS.md#public-api)). A new stable or
experimental export is also listed by name in `packages/holochart/src/exports-core.ts`. After any
export change run `pnpm api:report` and read the diff of `api-reports/holochart-runtime*.api.md`.
