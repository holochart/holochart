# @mk7s/holochart-traces-map

Web Mercator tile subplots and the `scattermap`, `choroplethmap` and `densitymap` trace families,
including their `mapbox` aliases. See the [package README](README.md) for integration and the
[root AGENTS.md](../../AGENTS.md) for workspace rules.

## Tests

- Unit: `pnpm test packages/traces-map`.
- Tile camera, gestures, hover, selection and dashboards: `pnpm test:maps`. The suite uses local
  fixtures, so testing does not require tile-provider credentials.
- Visual: run `pnpm test:visual -g <example id>` for affected map examples. Check the tile-map
  bundle sizes when changing the renderer or its dependencies.

## Rules

- Keep MapLibre optional and lazy. It owns the basemap and camera, and Holochart draws and
  picks the trace layers through the shared camera. The `white-bg` style works offline.
- Keep layout and trace schemas, defaults and registration synchronous. Regenerate
  `src/generated/` with `pnpm --filter @mk7s/holochart-schema-gen gen` after schema changes.

## Public API

Follow the [root stability rules](../../AGENTS.md#public-api) for `src/index.ts`. The umbrella
package exposes this optional browser-only API through `packages/holochart/src/map.ts`. Run
`pnpm api:report` after an export change and inspect the `holochart-traces-map` and `holochart-map`
reports.
