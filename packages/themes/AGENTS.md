# @mk7s/holochart-themes

Built-in templates (Holochart's own and the Plotly-compatible set), palettes and colorscales.

General rules: [root AGENTS.md](../../AGENTS.md).

## Tests

- Unit: `pnpm test packages/themes`: snapshots of the templates, contrast checks, and parity with
  plotly.py's templates (`plotly-py.test.ts`). Update a snapshot only when the change is meant.
- Visual: a template change moves many baselines; run `pnpm test:visual -g themes` first, then
  the whole suite.

## Rules

- Colors meet the contrast tests; a failing contrast check is a design question, not a test to
  relax.

## Public API

Everything `src/index.ts` exports is public and stable unless its TSDoc says `@experimental`
or `@internal` ([root AGENTS.md § Public API](../../AGENTS.md#public-api)). A new stable or
experimental export is also listed by name in `packages/holochart/src/exports.ts` (or
`exports-3d.ts`). After any export change run `pnpm api:report` and read the diff of
`api-reports/holochart-themes.api.md`.
