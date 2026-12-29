# Holochart

Use this when writing, fixing or reviewing a Holochart chart: a figure (`{ data, layout, config }`)
in JSON or TypeScript, a `createChart` call, or a Plotly figure to move to Holochart.

## Key facts

{{facts}}

## Make a chart: write, validate, look, describe

Do not hand back a figure you have not checked. The loop takes seconds.

1. Find a starting point: an example of the same chart type (`search_examples` in the MCP server,
   or the gallery at {{docs}}gallery/). Prefer copying an example's figure over writing one from
   memory.
2. Write the figure as JSON. Its JSON Schema is at `{{docs}}schema/v1/figure.schema.json`; a
   smaller schema per trace type with the attributes examples use is at
   `{{docs}}schema/v1/traces/<type>.core.schema.json`.
3. Validate, and apply the fixes:
   `npx -p @mk7s/holochart-export holochart validate figure.json --format json`. Every issue has a
   `path`, a `code`, a `message`, a `url` and often a `fix` (a JSON Patch on
   `{ data, layout, config }`). `--fix` applies the safe fixes and prints the repaired figure.
   In code: `validate(data, layout, registry.core, { config, suspicious: true })` and
   `repairFigure(figure, registry.core)` from `@mk7s/holochart/validate`.
4. Look at it: `holochart render figure.json -o chart.png`, then read the PNG.
5. Check it says what you meant: `holochart describe figure.json` prints the chart's accessible
   description, the generated summary ("Revenue rises from 12 (Jan) to 41 (Apr)") and its data
   tables; `--format json` adds `insights`, the same facts as data. If the summary does not match
   the point of the chart, fix the figure, not the summary.

With the MCP server (`npx -y @mk7s/holochart-mcp`) the same steps are the tools `get_schema`,
`validate_figure`, `render_figure` and `describe_figure`.

## Recipes

A line over time, with the data once in a dataset:

```json
{
  "datasets": { "sales": { "month": ["2024-01", "2024-02", "2024-03"], "revenue": [12, 30, 22] } },
  "data": [
    {
      "type": "scatter",
      "mode": "lines",
      "dataset": "sales",
      "x": "@month",
      "y": "@revenue",
      "name": "Revenue"
    }
  ],
  "layout": { "title": { "text": "Revenue" }, "yaxis": { "title": { "text": "k$" } } }
}
```

In a web page, don't write out data that is already in a file: name its URL (CSV, TSV, JSON, Arrow
or Parquet), as in `"datasets": { "sales": { "url": "/data/sales.csv" } }`. The CLI and the MCP
server draw without network access and don't load it.

Bars by category, sorted, with values on the bars:

```json
{
  "data": [
    {
      "type": "bar",
      "x": ["North", "South", "East"],
      "y": [42, 31, 18],
      "text": [42, 31, 18],
      "textposition": "outside"
    }
  ],
  "layout": { "xaxis": { "categoryorder": "total descending" } }
}
```

In TypeScript:

```ts
import { createChart } from '@mk7s/holochart';

const chart = createChart(document.getElementById('chart')!, figure);
await chart.ready;
console.log((await chart.describe())?.overview);
```

From Plotly: `holochart convert plotly.json` writes the Holochart figure and reports what did not
carry over (`scattergl` becomes `scatter`, unsupported attributes are listed).

## Common mistakes

- `scattergl` or `scatterpolargl`: use `scatter` and `scatterpolar`; every trace is GPU-drawn.
- Tile maps (`scattermap`, `choroplethmap`, `densitymap`) without their add-on: in code they need
  `import '@mk7s/holochart/map'` and `maplibre-gl`. For a map without streets or imagery, use
  `scattergeo` or `choropleth`.
- A log axis with zero or negative values, a category axis of numeric strings, a fixed `range`
  that hides every point, `opacity: 0`, or a pie with negative values: valid, but the chart shows
  nothing useful. `validate(…, { suspicious: true })` reports them with code `suspicious`.
- Misspelled attributes are dropped with a warning, not an error: always read the warnings
  (`unknown-attribute` carries the nearest name and a fix).
- `require('@mk7s/holochart')`: the packages are ESM-only. `three` is a peer dependency.
- A figure written by a model and shown to a user: set `config.untrusted: true` (links removed,
  URLs limited to `config.allowedOrigins`, size limits).

## Issue codes

{{issues}}

## More

- Docs index for agents: {{docs}}llms.txt (every page is also Markdown: add `.md` to its URL).
- Gallery examples with their figures, as JSON: {{docs}}examples.json (2 MB: filter it by
  `traceTypes` or `tags`).
- Guide for agents: {{docs}}guides/ai-agents
- Errors and fixes: {{docs}}reference/errors
