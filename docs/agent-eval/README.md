# Agent eval results

How often does an agent get a Holochart chart right? Each report in this folder is one run of
`tools/agent-eval` (backlogv3 V3-AG9), named `<date>-<model>.md`, with the raw results beside it
as `.json`.

A full run asks the model for 211 charts across 15 families. Each task gives a plain-language
request and a small table. The families include Cartesian and polar charts, distributions,
hierarchies, grids, 3D, finance, maps, multivariate charts, Sankey flows, networks, and tables. A run
uses four conditions.

| Condition  | What the model gets besides the request                            |
| ---------- | ------------------------------------------------------------------ |
| `none`     | Nothing: what it already knows of Holochart.                       |
| `llms`     | `llms.txt`, the docs index for agents, in the system prompt.       |
| `examples` | The three gallery examples that best match it, with their figures. |
| `mcp`      | The Holochart MCP server's tools.                                  |

An answer passes when its figure (or Express spec) validates with no errors, has the right trace
types, maps the right columns, draws in headless Chromium, and, where the task says so, its
`insights` show the expected trend, correlation, largest part, highest point or price change.
Column checks apply to visible traces of the requested type, including nested encodings such as
bubble size, Sankey link values and parallel-coordinate dimensions. Grouped tasks require a
distinct trace with the right rows for each group. Mixed charts check each requested trace
type’s columns independently. Some tasks also grade specific figure
properties, such as bar depth, projection tilt, the authored states of animation frames, volume
rendering mode, streamtube seeds, brushed parallel-coordinate ranges, density aggregation,
worker binning, accessible chart settings, error bars, axis controls, precomputed quartiles,
hierarchy layout, Sankey placement, table formatting, map projections, and 3D camera and
contour options. Tile-map tasks grade map position, GeoJSON geometry and joins, and density
weights. Network tasks grade node positions and link endpoints, directed chord matrices, and
decision tree parents, statuses and card content.

A task Holochart cannot pass yet carries a `knownGap` note; reports list those separately, and
the self-check fails when one starts passing, so the note gets removed. No task has one today.

## Running it

Check the harness and the tasks with no model (free, offline apart from Chromium):

```bash
pnpm agent-eval --self-check
```

The [Agent eval references workflow](../../.github/workflows/agent-eval.yml) runs 13 offline
reference tasks nightly. Manual dispatch defaults to all 211 tasks and also offers the smaller
suite. Each run uploads dated Markdown and JSON reports as workflow artifacts.

The opt-in Plotly.js comparison selects the same 146 tasks across 14 chart families for every
requested condition. These tasks share checks for trace types, column mappings and requested
settings. Plotly answers must pass the native validator and export a PNG in Chromium using the
pinned strict Plotly.js 4.1.1 bundle. The first comparison fetches the pinned bundle from npm.
The first geographic comparison also caches a world basemap with a pinned checksum. The grading
browser serves those assets locally and blocks external requests.
[Plotly.js function reference](https://plotly.com/javascript/plotlyjs-function-reference/),
[Plotly.js 4.1.1 world basemap](https://github.com/plotly/plotly.js/blob/0aabc3c5cc4f1d91fd6dd3846c5353de1beb0885/dist/topojson/world_110m.json)

```bash
pnpm agent-eval --self-check --conditions none,plotly
```

The D3 comparison covers five shared tasks with step and dashed lines, horizontal and vertical
bars, and a scatter plot with error bars. The same requests run under every selected condition.
D3 answers supply JavaScript for an SVG chart. The grader checks sampled paths, bar dimensions
against the category labels, a horizontal legend, and scatter positions and error extents.
It requires Docker, runs Chromium as a non-root user with the Chromium sandbox enabled, and
disables container networking. The first comparison fetches the pinned D3 bundle and Playwright
sandbox profile and uses the pinned Playwright image.
[Playwright Docker documentation](https://playwright.dev/docs/docker),
[Docker none network driver](https://docs.docker.com/engine/network/drivers/none/)

```bash
pnpm agent-eval --self-check --conditions none,plotly,d3
```

Run a Claude model. This calls the Claude API and costs money; without `--yes` it only prints
the plan.

```bash
pnpm add -Dw @anthropic-ai/sdk
```

```bash
ant auth login   # or set ANTHROPIC_API_KEY
```

```bash
pnpm agent-eval --model claude-opus-5-5 --yes
```

`--conditions`, `--family`, `--tasks`, `--effort`, `--max-turns` and `--concurrency` narrow or
tune a run; `tools/agent-eval/src/cli.ts` lists them all.
