# Holochart workspace

Use [CONTRIBUTING.md](CONTRIBUTING.md) for development commands and contribution guidance.

## Package map

All published JavaScript packages share one version. Workspace packages import each other's TypeScript
sources through the `source` export condition, so nothing needs building first for tests,
the sandbox or `node --conditions=source script.ts`.

| Package                     | Owns                                                                          |
| --------------------------- | ----------------------------------------------------------------------------- |
| `packages/core`             | Figure model, attribute schema, validation, defaults, diff/update plan        |
| `packages/render`           | three.js renderer, viewports, GPU primitives, picking, built-in fonts         |
| `packages/runtime`          | `createChart`, the pipeline, update API, events, trace/component contracts    |
| `packages/components`       | Axes, legend, colorbar, annotations, shapes, hover labels, modebar, …         |
| `packages/themes`           | Templates, palettes, colorscales                                              |
| `packages/locales`          | Locale modules (UI strings, number and date formats)                          |
| `packages/express`          | `hx.scatter(data, …)`: tables to figures, facets, frames                      |
| `packages/traces-*`         | Trace families: basic, stats, sci, finance, hier, geo, graph, 3d              |
| `packages/holochart`        | `@mk7s/holochart`: the full bundle, subpath entries, IIFE builds              |
| `packages/export`           | Headless export for Node and the `holochart` CLI                              |
| `packages/mcp`              | MCP server for chart generation, validation, sharing, and rendering           |
| `packages/holochart-py`     | The Python package (`pip install holochart-py`), its widget and bridges       |
| `apps/sandbox`, `apps/docs` | Dev sandbox (`pnpm dev`) and the docs site (`pnpm docs`)                      |
| `examples/`                 | One source for the sandbox, docs, gallery and visual tests                    |
| `deploy/`                   | Docs proxy, sharing service, and hosting configuration                        |
| `docs/`                     | Architecture decisions and release runbooks                                   |
| `api-reports/`              | Generated snapshots of public package exports                                 |
| `tools/`                    | schema-gen, api-report, gallery-gen, geo-data, bench, the trace scaffold      |
| `tests/`                    | Browser suites (visual, interaction, bundle, package, a11y) and tooling tests |
