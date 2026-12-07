# ADR-019: A runtime package owns charts, the pipeline and the plugin contracts

- **Status:** Accepted
- **Date:** 2026-09-23
- **Deciders:** M1 runtime workstream
- **Related stories:** E22.1, E22.2, E7.1, E4.1, E4.3, E9.1, E21.1; plan §4.1, §4.2, §4.4, §7

## Context

Plan §4.1 originally put the figure model, calc pipeline, layout engine, event bus, registry and
update planner in `core`, and three.js code in `render`. Something has to connect them: create a
render root for an element, run validate → defaults → calc → layout → plot → render, map updates to
the stages their edit types declare, and hand traces and components their scales, viewports and
primitives.

Constraints:

- `core` must stay pure and renderer-free (plan §3 principle 3): its code runs in tests without a
  GPU and, later, in a Web Worker (ADR-011). It cannot import `render` or three.js.
- Trace modules need both sides: a schema and `supplyDefaults` (pure) and a `plot` part that
  creates GPU primitives. Plan E22.1 wants built-ins to use only a public contract, the same one
  third-party plugins use.
- Components (axes, legend, title, …) also need layout-time hooks (margin pushes) and drawing.
- Partial bundles (E21.1) must be able to register only the modules they use.

## Decision

We add `@mk7s/holochart-runtime` (`packages/runtime`), depending on `core` and `render`:

- **Chart runtime.** `createChart(el, figure, options?)` returns a `Chart` with `update`, `react`,
  `restyle`, `relayout`, `updateAttributes`, `addTraces`, `deleteTraces`, `moveTraces`, `resize`,
  `on`/`once`/`off`, `destroy`, and escape hatches (`chart.three`, `getTraceObjects`). The
  Plotly-style functional API (`newPlot`, `react`, `restyle`, `relayout`, `update`, `purge`, …) is
  keyed by element. Every call returns a promise that resolves after the frame is drawn.
- **Pipeline orchestration.** Update calls edit the figure input synchronously and merge the stages
  core's planner declares into one pending plan, run once per microtask (several calls cost one
  pipeline run and one frame, ADR-007). Supply-defaults always runs; calc runs per invalidated
  trace; layout (size, margins, axis domains → one scissored 2D viewport per cartesian subplot,
  autorange → `DataTransform` per subplot) runs when a `calc`/`layout`/`ticks`/`plot` stage is
  declared; trace views receive a `TraceUpdatePlan { calc, plot, style, transform }`, so a color
  restyle is style-only and an axis-range relayout is transform-only (uniforms, no uploads).
- **Contracts.** The runtime defines the render-side contracts: `TraceModule` extends core's
  `TraceModule` with `calc`, `extremes` (autorange) and `plot: { create(ctx) → TraceView }` where
  `TraceView { update(ctx, plan), dispose? }`; later `hoverPoints`, `legendIcon`, … join it.
  `ComponentModule` extends core's with `pushMargin` and `draw: { create(ctx) → ComponentView }`.
  Contexts give access to primitives, the viewport, scales (`AxisInfo`), subplots, the overlay and
  `invalidate`. Core keeps typing the render parts as `unknown`.
- **Registry.** `register(...modules)` accepts trace modules, components and templates (locales,
  symbols and scale types later), warns on duplicate names, is idempotent for the same object, and
  supports introspection (`registry.list()`). It wraps core's registry, which keeps driving
  defaults, validation and edit-type planning. `createChartRegistry()` gives isolated registries.
- **Dependency direction.** `traces-*` and `components` depend on `runtime` (never the reverse). A
  trace package exports one module object combining core's schema/defaults parts with the runtime's
  render parts. The `@mk7s/holochart` bundle registers the built-ins and re-exports core and the
  runtime (`render` stays namespaced).

## Implementation organization (2026-10-11)

V2-B1 keeps `Chart` in `src/chart.ts` as the public facade and moves its implementation into
`src/pipeline/`. A chart owns one private `ChartState`; stages receive that state explicitly.
None of the state or stage helpers is exported from the package entry point.

- `updates.ts` prepares edits before committing them and plans streaming and structural edits.
- `scheduler.ts` batches calls, checkpoints the input and rolls back strict-mode rejections.
  `settle.ts` follows text, fonts and component follow-ups before resolving update promises.
- `mount.ts` owns the renderer, observers, interaction attachment and teardown. `run.ts`
  orchestrates defaults, calc, axis layout and views; `calc.ts`, `axis-state.ts` and
  `axis-layout.ts` own the cross-trace and axis stages.
- `views.ts` owns trace and component views; `selection.ts` and `interaction.ts` connect their
  selection and range operations to the public chart. `export-source.ts` captures a figure and
  interactive selection for offscreen export.
- Animation hook construction lives in `anim/animation.ts`, loaded on first animation. Hooks
  are passed to that lazy module, preserving the existing chunk boundary.
- `contracts.ts` is a type-only facade over `contracts/`: axes, traces, accessibility,
  interaction, components and registration keep their original names and signatures. The
  coordinate-frame contracts added by V2-B6 live in their own family too.
- `fx/interaction.ts` keeps the controller interface. `fx/interactions/` owns stable listener
  state, lifecycle and frame scheduling, pointer dispatch, hover and spikes, drag ranges,
  selection geometry, wheel and pinch. `fx/keyboard-utils.ts` owns pure key mapping, ordering,
  range math and announcements; `fx/keyboard.ts` keeps the keyboard controller and re-exports
  its previous utility names.

The split preserves the public API. Each extracted module has a 90% coverage gate for lines,
functions, branches and statements; the aggregate runtime gate remains too. A repository test
keeps every runtime TypeScript source and test within 800 lines. Interaction tests are split
by scenario and use an explicit shared harness. V2-B2 / ADR-011 builds on this boundary with
the separate async calc contract and worker ownership changes.

## Consequences

### Positive

- `core` stays pure and worker-ready; everything that touches three.js or the DOM lives in
  `render` (primitives) or `runtime` (orchestration).
- One public contract for built-ins and plugins; partial bundles are
  `register(scatter, bar)` on top of the runtime (E21.1).
- The pipeline is unit-testable with a fake renderer and scheduler (no WebGL in Vitest); layout
  math, planning and update semantics are pure functions.

### Negative

- One more package to version and document; plan §4.1's "core owns layout/event bus/registry"
  wording moves partly to the runtime (layout math that needs no renderer may move back to core if
  a worker needs it).
- The runtime and core registries are two layers over the same modules; the runtime one must be the
  only one apps touch.
- Contract changes ripple into every trace package; the contract is internal until M7 (E22).

### Follow-ups

- Wave 2: axes component (ticks, lines, labels) through `ComponentModule.draw`, iterative
  automargin (E4.2) through `pushMargin`, full scatter (lines/text/fills), hover and zoom (uirevision
  GUI edits via core's `recordGuiEdit`).
- Lifecycle hooks (E22.5), locale/symbol/scale-type registration (E22.2), `crossTraceCalc`.
- An import-boundary lint rule so built-ins import only public entry points (E22.1).

## Alternatives considered

### Put the runtime in `core`

Simplest graph, as plan §4.1 first sketched. Rejected: core would import three.js (through
`render`), breaking the pure-pipeline and worker goals.

### Put the runtime in the `@mk7s/holochart` bundle

No new package, but partial bundles would have no place to get `createChart` without every
built-in, and trace packages could not depend on the contracts without depending on the bundle
(a cycle).

### Put the contracts in `render`

`render` would learn about figures, traces and axes, which it deliberately does not (primitives only
draw typed arrays through a `DataTransform`).

## References

- `plan.md` §3, §4.1, §4.2, §4.4, §7, E22.1, E22.2, E7.1, E4.1, E4.3, E21.1
- [ADR-004](004-one-webgl-context-per-figure.md), [ADR-007](007-on-demand-rendering.md),
  [ADR-008](008-pixel-space-orthographic-2d-camera.md), [ADR-011](011-calc-in-web-worker.md)

## Final-coordinate interaction preparation (2026-10-12)

`TraceModule.prepareInteraction(calc, trace, ctx, plan)` may return a promise. Runtime calls it
on visible calculated traces after final cross-trace calc/category sorting, and waits before
extremes/layout/views. Every prepared member remains hidden from `getCalcdata` until the batch
finishes. Hooks receive their module as `this`, worker preference, signal and final update plan;
`plan.calc` includes stacking and streaming changes. Abort/failure follows the existing calc
retry and latest-ready boundary. Synchronous hooks add no promise turn. Scatter uses this phase
to prepare its hover tree and summaries from final coordinates without changing its native
`calc`/`calcAppend` return types. These hooks remain experimental with the plugin contract.

## Subplot coordinate frames (2026-10-12)

V2-B6 adds an optional `TraceModule.coordinateFrame(calc, trace, ctx)` hook and a frame on
component select areas. A frame owns named dimensions and mappings to/from container CSS pixels.
The interaction pipeline carries it into hover and selection and routes select-area traces by
frame id, so a plugin can use its own subplot-reference attribute without a runtime branch.
The mappings stay owned by the subplot; runtime does not recognize polar, geo or plugin units.

Hover coordinates are ephemeral and absent when the frame has no inverse at the pointer.
The trace still receives the screen pointer, which a GPU picker or other screen hit test may
need. Selection retains its original screen box/lasso; `coordinateSelectionContains` projects
a candidate into that gesture, with no nonlinear coordinate-box approximation. Polar and geo
consume these queries; scatter traces reuse their existing projected-position indexes. Globe
surface mappings follow the orthographic camera, while raised regions keep GPU picking.
Legacy cartesian and hand-built queries retain their existing fields.

## Config diagnostics (2026-10-12)

V2-B7 forwards `config.debug` to the core attribute planner and loads a small pipeline logger
on demand. Phase marks are inert when debugging is off. The logger reports batched plans and
wall-clock phase durations, including suspended calc, with complete/failed/aborted outcomes.
Its import marks the run pending and checks the run's abort signal before starting the pass;
updates arriving during loading therefore follow the latest draw through the existing scheduler.
The diagnostic load, later text/font settling and GPU frame rendering are outside these timings.

`pnpm lint:config` audits every config schema leaf against executable consumer witnesses or an
explicit no-effect compatibility description. It runs in CI as well as the unit architecture
checks. The unused text-renderer selector is removed; retained compatibility flags describe
only their actual behavior. The logger is a separate ESM chunk, inlined by the self-contained IIFE.

## Layout-space interaction boundary (2026-10-12)

Trace modules can set `prepareInteractionStage: 'layout'` when projected coordinates depend on
the final subplot. `pipeline/interactions.ts` filters each stage's batch; `run.ts` awaits the
layout batch after autorange, automargins and cross-trace layout, before drawing. The default
calc batch keeps its earlier position. Both stages use the same cancellation, readiness and
failed-batch retry behavior. Scatterpolar uses this for its initial/pipeline-update projected
index; direct view mutations remain separate refresh work. The stage field is experimental,
and its public declaration is tracked by the API reports.
