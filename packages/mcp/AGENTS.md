# @mk7s/holochart-mcp

The MCP server, its CLI transports, chart tools, docs and example resources, and the chart app.
See the [package README](README.md) for supported transports and tools and the
[root AGENTS.md](../../AGENTS.md) for workspace rules.

## Tests

- Generate local fixtures with `node --conditions=source packages/mcp/scripts/gen-data.ts` from
  the root, then run `pnpm test packages/mcp`. `pnpm --filter @mk7s/holochart-mcp build` also
  runs the generator. Edit the source examples or docs and regenerate `generated/`.
- For changes to tool rendering or the chart app, run the render and describe cases in
  `tests/bundle/headless-export.spec.ts` with the packaged browser assets.

## Rules

- Keep tool schemas and output aligned with `@mk7s/holochart-core`. Use
  `@mk7s/holochart-export` for headless rendering and descriptions.
- Treat client figures as untrusted. Preserve the existing origin and figure limits across
  transports, render paths and the inline chart app.

## Public API

Follow the [root stability rules](../../AGENTS.md#public-api) for `src/index.ts`. Run
`pnpm api:report` after an export change and inspect `api-reports/holochart-mcp.api.md`.
