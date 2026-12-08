# @mk7s/holochart-export

Headless export for Node: render a figure to PNG, SVG, PDF or HTML through Playwright, and the
`holochart` CLI (`src/cli.ts`).

General rules: [root AGENTS.md](../../AGENTS.md).

## Tests

- Unit: `pnpm test packages/export`. Tests that launch a browser need
  `pnpm exec playwright install chromium`.

## Rules

- The `playwright` dependency's version is pinned with the root `@playwright/test` and the CI
  images: upgrade them together.

## Public API

Everything `src/index.ts` exports is public and stable unless its TSDoc says `@experimental`
or `@internal` ([root AGENTS.md § Public API](../../AGENTS.md#public-api)). A new stable or
experimental export is also listed by name in `packages/holochart/src/exports.ts` (or
`exports-3d.ts`). After any export change run `pnpm api:report` and read the diff of
`api-reports/holochart-export.api.md`.
