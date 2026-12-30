---
name: holochart
description: Write, validate, render and describe Holochart charts (Plotly-format figures drawn with WebGL): use when creating or fixing a Holochart figure or createChart call, choosing a chart type, or converting a Plotly figure.
---

<!-- Generated from the Holochart docs (https://mk7s.dev/holochart/agents/). -->

# Holochart

Use this when writing, fixing or reviewing a Holochart chart: a figure (`{ data, layout, config }`)
in JSON or TypeScript, a `createChart` call, or a Plotly figure to move to Holochart.

## Key facts

- Install: `npm install @mk7s/holochart@0.1.0-alpha.2 three@0.187.0` (`three` is a peer
  dependency; the packages are ESM-only). A script-tag build is on jsDelivr.
- Draw: `createChart(element, { data, layout, config })` returns a `Chart`. Update it with
  `chart.react(figure)`, `chart.restyle(...)`, `chart.relayout(...)`, `chart.extendTraces(...)`;
  free it with `chart.destroy()`. Plotly-style functions (`newPlot`, `react`, `restyle`,
  `relayout`, `purge`) take the element and resolve to the chart.
- A figure is Plotly's: `data` is an array of traces with a `type` (`scatter`, `bar`, `heatmap`,
  `surface`, `scatter3d`, `pie`, `sunburst`, `candlestick`, `choropleth`, ...), `layout` holds
  axes, legend, annotations and shapes. Use `scatter` where Plotly uses `scattergl`; every trace
  is GPU-drawn, so there is no separate WebGL trace type.
- Data can live once in `datasets` and be referenced by column: a trace sets
  `dataset: 'sales'` and attributes use `'@month'`. Arrays may be typed arrays.
- Shortest of all, for the CLI and the MCP server: an Express spec,
  `{ "express": "bar", "dataset": "sales", "x": "month", "y": "revenue", "color": "region" }`,
  names an Express function (`hx.bar`, ...) and its options, and expands to the full figure.
  In code, `express.fromSpec(spec)`.
- Check a figure before drawing it: `validate(data, layout, registry.core, { config })` returns
  issues with a `path`, a message and a suggestion. `chart.describe()` returns the chart as text.
- Save and restore: `chartToJSON(chart)` and `figureFromJSON(json)` round-trip a figure,
  typed arrays included.
- Holochart's default look is dark. `layout.template: 'plotly'` (or `'plotly_white'`) gives
  Plotly's look.
- Python: `holochart-py` displays Plotly figures in Jupyter through the `holochart` renderer
  (`pio.renderers.default = "holochart"`) or `HolochartWidget(fig)`.
- Maps are add-ons to the full bundle: `import '@mk7s/holochart/geo'` for `scattergeo` and
  `choropleth`; `import '@mk7s/holochart/map'`, plus `maplibre-gl`, for the tile maps `scattermap`,
  `choroplethmap` and `densitymap`.
- Images: `chart.toImage({ format })` and `chart.downloadImage({ format })` write
  PNG, JPEG, WebP, SVG, PDF and PowerPoint.
- Every Plotly trace type is supported. Not supported yet: LaTeX in text, non-Gregorian calendars. See the Plotly compatibility page for attribute-level detail.

## Make a chart: write, validate, look, describe

Do not hand back a figure you have not checked. The loop takes seconds.

1. Find a starting point: an example of the same chart type (`search_examples` in the MCP server,
   or the gallery at https://mk7s.dev/holochart/gallery/). Prefer copying an example's figure over writing one from
   memory.
2. Write the figure as JSON. Its JSON Schema is at `https://mk7s.dev/holochart/schema/v1/figure.schema.json`; a
   smaller schema per trace type with the attributes examples use is at
   `https://mk7s.dev/holochart/schema/v1/traces/<type>.core.schema.json`.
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

- `unknown-attribute`: The attribute does not exist where it was written, so the chart ignores it.
- `invalid-value`: The value has the wrong type, is not one of the allowed values, or is out of range for an attribute that does not clamp.
- `out-of-range`: A number outside the attribute's range, for an attribute that clamps.
- `invalid-container`: A value that should be an object or an array is not (`marker: 5`, `annotations: {}`, a trace that is not an object).
- `unknown-trace-type`: The trace's `type` is not registered, so the trace is hidden.
- `unknown-template`: `layout.template` names a template that is not registered.
- `deprecated`: The attribute still works, but will be removed; the message names what to use instead.
- `suspicious`: A figure that is valid but probably does not show what was meant.
- `calc-failed`: A trace's calc stage threw after the figure validated: the call that drew rejects with a `ChartError` whose `issue.path` is the trace (`data[2]`) and whose `cause` is the original error.
- `render-failed`: A trace's view threw while drawing, reported like `calc-failed`.
- `limit-exceeded`: With `config.untrusted`, the figure has more traces, a longer array or string, deeper nesting or more values in all than the limits allow.
- `blocked-content`: With `config.untrusted`, a link, a URL outside `config.allowedOrigins`, or a custom modebar button was removed from the figure.

## More

- Docs index for agents: https://mk7s.dev/holochart/llms.txt (every page is also Markdown: add `.md` to its URL).
- Gallery examples with their figures, as JSON: https://mk7s.dev/holochart/examples.json (2 MB: filter it by
  `traceTypes` or `tags`).
- Guide for agents: https://mk7s.dev/holochart/guides/ai-agents
- Errors and fixes: https://mk7s.dev/holochart/reference/errors
