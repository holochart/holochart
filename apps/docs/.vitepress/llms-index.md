# Holochart

> Holochart is a declarative, GPU-rendered charting library for the browser, built on three.js
> and WebGL2. It reads Plotly's figure format (`{ data, layout, config, frames }`) and function
> names, draws every trace with the GPU, and puts 2D and 3D charts in one pipeline. A Python
> bridge renders Plotly figures in Jupyter.

Holochart is in alpha (0.1.0-alpha); pin the exact version. Every page below is also available
as Markdown by adding `.md` to its URL. Examples on the pages are TypeScript; each page's
Markdown includes the source of its live examples.

{{release}}

Key facts for writing Holochart code:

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
  <!-- claim:export-formats -->PNG, JPEG, WebP, SVG, PDF and PowerPoint<!-- /claim -->.
- Not supported yet: <!-- claim:missing-charts -->ternary, Smith, carpet and quiver charts<!-- /claim -->
  (<!-- claim:missing-types -->`scatterternary`, `scattersmith`, `carpet`, `scattercarpet`, `contourcarpet` and `quiver`<!-- /claim -->),
  LaTeX in text, non-Gregorian calendars. See the Plotly compatibility page for attribute-level detail.

Site: {{site}}
