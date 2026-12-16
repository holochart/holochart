# @mk7s/holochart-core

The renderer-free heart of Holochart: the figure model, the attribute schema system, coercion,
validation and its issue codes, defaults (`supplyDefaults`), templates, scales, serialization, the
diff and update planner, the registry's renderer-free trace contract (`CoreTraceModule`), and the
`./worker` entry. No three.js, no DOM.

General rules: [root AGENTS.md](../../AGENTS.md). Background:
[ARCHITECTURE.md § Figure model](../../ARCHITECTURE.md#figure-model).

## Tests

- Unit: `pnpm test packages/core`. Property tests live in `src/__testing__/`
  ([CONTRIBUTING.md § Property tests](../../CONTRIBUTING.md#property-tests)).
- Coverage: `pnpm test:coverage` enforces 90% (lines, functions, branches, statements).
- Schema changes: regenerate with `pnpm --filter @mk7s/holochart-schema-gen gen` and run
  `pnpm lint:config`.

## Rules

- Must not import three.js, the DOM, or any other `@mk7s/*` package: everything else depends on
  core.
- `src/generated/` (config and layout types, `plot-schema.json`, trace attributes) is generated:
  change the schema, then regenerate.
- Validation issue codes and messages are documented in `apps/docs/reference/errors.md`; a new
  code is added there too.
- Keep the data pipeline pure so it is tested without a GPU.

## Public API

Everything `src/index.ts` exports is public and stable unless its TSDoc says `@experimental`
or `@internal` ([root AGENTS.md § Public API](../../AGENTS.md#public-api)). A new stable or
experimental export is also listed by name in `packages/holochart/src/exports.ts` (or
`exports-3d.ts`). After any export change run `pnpm api:report` and read the diff of
`api-reports/holochart-core.api.md` and `holochart-core-worker.api.md`.
