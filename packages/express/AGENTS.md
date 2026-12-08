# @mk7s/holochart-express

The Express API: one call from tabular data to a figure (`hx.scatter(data, { x, y, color })`),
with grouping, facets, animation frames, marginals, ECDF and the figure factories (`src/ff/`).

General rules: [root AGENTS.md](../../AGENTS.md).

## Tests

- Unit: `pnpm test packages/express` and `tests/express/`.
- Visual: `pnpm test:visual -g express`.

## Rules

- Behavior follows Plotly Express where an equivalent exists; say so in the TSDoc where it
  differs.

## Public API

Everything `src/index.ts` exports is public and stable unless its TSDoc says `@experimental`
or `@internal` ([root AGENTS.md § Public API](../../AGENTS.md#public-api)). A new stable or
experimental export is also listed by name in `packages/holochart/src/exports.ts` (or
`exports-3d.ts`). After any export change run `pnpm api:report` and read the diff of
`api-reports/holochart-express.api.md`.
