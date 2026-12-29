# @mk7s/holochart-mcp

An [MCP](https://modelcontextprotocol.io) server for [Holochart](https://mk7s.dev/holochart): a
model can find a chart type, write a figure against its JSON Schema, validate it with fixes,
render it to a PNG and read its description, from any MCP client.

```sh
claude mcp add holochart -- npx -y @mk7s/holochart-mcp
```

Other clients: `{ "command": "npx", "args": ["-y", "@mk7s/holochart-mcp"] }` in their MCP
configuration. `render_figure` and `describe_figure` need Chromium:
`npx playwright install chromium`.

## Tools

| Tool                    | What it does                                                   |
| ----------------------- | -------------------------------------------------------------- |
| `list_chart_types`      | Every trace type, with a one-line description                  |
| `get_schema`            | JSON Schema of a trace type, `layout`, `config` or `figure`    |
| `search_examples`       | Gallery examples by what they show, most with a working figure |
| `validate_figure`       | Issues with fixes (JSON Patch) and docs links; optional repair |
| `render_figure`         | The chart as a PNG image                                       |
| `describe_figure`       | The chart's accessible description and data tables             |
| `convert_plotly_figure` | A Plotly figure in, a Holochart figure and a loss report out   |

Resources: `holochart://docs/llms.txt`, `holochart://docs/{path}` (a docs page as Markdown,
fetched from mk7s.dev; not with `--offline`) and `holochart://examples/{id}`. Prompt:
`make_chart`, which walks search, schema, validate, render and describe.

In clients that support [MCP Apps](https://modelcontextprotocol.io/docs/extensions/apps),
`render_figure` names the view `ui://holochart/chart.html`: the chart drawn live from the tool's
input, with the PNG as the fallback. The view inlines the script-tag build and loads only the
default font, from `https://cdn.jsdelivr.net`.

Pass `poster: true` to `render_figure` to also receive `structuredContent.posterHtml`. The
markup is an accessible `<img slot="poster">` with the PNG embedded. Put it inside a
`<holo-chart>` element to show the image before the live chart draws.

Every figure is untrusted (`config.untrusted`): size limits apply, and links, URLs outside
`config.allowedOrigins` and custom modebar buttons are removed.

## Transports

```sh
npx @mk7s/holochart-mcp                      # stdio (default)
npx @mk7s/holochart-mcp --http --port 3333   # streamable HTTP at http://127.0.0.1:3333/mcp
```

The HTTP server listens on localhost and rejects other `Host` headers (DNS rebinding). Exposing
it with `--host` gives anyone who can reach it a headless browser: add authentication first.

## Embedding

```ts
import { createHolochartServer } from '@mk7s/holochart-mcp';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

await createHolochartServer().connect(new StdioServerTransport());
```

The gallery index (every example's description, thumbnail link and, for most, its figure) and
`llms.txt` ship in `generated/`, written by `scripts/gen-data.ts` at build.
