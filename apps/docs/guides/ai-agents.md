---
title: AI agents
description: Let a language model make Holochart charts and check its own work. The docs as Markdown, JSON Schemas, the holochart CLI, the MCP server for Claude, Cursor and VS Code, and safe handling of figures a model wrote.
status: complete
since: 0.1.0-alpha.1
---

# AI agents

A model that writes charts needs four things: to know the library, a schema to write against, a
way to check what it wrote, and a way to see the result. Holochart has each of them, and treats
what the model writes as untrusted input.

## The docs, as Markdown

- [`/holochart/llms.txt`](https://mk7s.dev/holochart/llms.txt): what Holochart is, the figure
  model, and a link to every page.
- [`/holochart/llms-full.txt`](https://mk7s.dev/holochart/llms-full.txt): the guides and
  fundamentals in one file, under 100,000 tokens.
- Every page as Markdown: add `.md` to its URL, for example
  [`/holochart/fundamentals/figures.md`](https://mk7s.dev/holochart/fundamentals/figures.md).

## The gallery, as JSON

[`/holochart/examples.json`](https://mk7s.dev/holochart/examples.json) lists every
[gallery](/gallery/) example with its `title`, `description`, `tags`, `traceTypes`, a link to its
page and `source`, and a `thumbnail` picture. Most entries also hold the `figure` itself, ready to
copy or to put in a prompt; figures over 8 kB and pages with several charts leave it out. The file
is large (about 2 MB), so filter it before giving it to a model:

```bash
curl -s https://mk7s.dev/holochart/examples.json | jq '[.[] | select(.traceTypes == ["sankey"])] | .[:3]'
```

The MCP server's `search_examples` tool searches the same list.

## JSON Schemas

A JSON Schema (draft 2020-12) for each trace type, for `layout`, for `config` and for the whole
figure, under `https://mk7s.dev/holochart/schema/v1/`:

| File                             | What it is                                                     |
| -------------------------------- | -------------------------------------------------------------- |
| `figure.schema.json`             | `{ data, layout, config }`, referring to the files below       |
| `traces/<type>.schema.json`      | Every attribute of one trace type                              |
| `traces/<type>.core.schema.json` | The attributes the gallery uses: small enough for a tool input |
| `layout.schema.json`             | Every layout attribute (`layout.core.schema.json`: the core)   |
| `config.schema.json`             | Chart configuration                                            |

The trace and layout files hold everything they need, so a tool's input schema can be one file.
`traces/scatter.core.schema.json` is about 7,000 tokens; the full one is about 15,000.

These files follow the latest docs. To check figures against one version, take
`figure-json-schemas.tar.gz` from that version's
[GitHub release](https://github.com/holochart/holochart/releases) (from 0.1.0-alpha.2 on).

## The CLI

`@mk7s/holochart-export` installs a `holochart` command:

```sh
npx -p @mk7s/holochart-export holochart validate figure.json
```

```text
error: data[0].type: unknown trace type 'scater'; did you mean 'scatter'? (the trace is hidden)
  fix (a guess): use the trace type 'scatter'
  see: https://mk7s.dev/holochart/reference/errors#unknown-trace-type
```

| Command                                 | What it does                                                         |
| --------------------------------------- | -------------------------------------------------------------------- |
| `validate fig.json [--format json]`     | Every issue, with a fix and a docs link. Exit code 1 on errors.      |
| `validate fig.json --fix [--fixes all]` | Apply the fixes and print the repaired figure.                       |
| `render fig.json -o fig.png`            | Render in headless Chromium (PNG, JPEG, WebP, SVG or PDF).           |
| `describe fig.json`                     | The chart's accessible name, summary and data tables, as Markdown.   |
| `convert plotly.json -o fig.json`       | A Plotly figure in; a Holochart figure and a report of what is lost. |

`validate` also reports figures that are valid but probably wrong: a log axis with data at or
below zero, numbers on a category axis, every point outside a fixed axis range, a pie with
negative values. The same checks run from Node with `validateFigure`, `repairFigure` and
`convertPlotlyFigure`. See [Errors and warnings](../reference/errors#issues-and-their-fixes) for
every issue code and the fixes.

## The MCP server

`@mk7s/holochart-mcp` puts the loop inside any client that speaks the
[Model Context Protocol](https://modelcontextprotocol.io):

| Tool                    | What it does                                                       |
| ----------------------- | ------------------------------------------------------------------ |
| `list_chart_types`      | Every trace type, with a one-line description                      |
| `get_schema`            | The JSON Schema of a trace type, `layout`, `config` or `figure`    |
| `search_examples`       | Gallery examples by what they show, most with a working figure     |
| `validate_figure`       | Issues with fixes and docs links; `fix: 'safe'` returns the repair |
| `render_figure`         | The chart as a PNG image, so the model can look at it              |
| `describe_figure`       | What the chart says, as its screen-reader description and as data  |
| `convert_plotly_figure` | A Plotly figure in, a Holochart figure and a loss report out       |

It also serves `llms.txt` and every docs page as resources, and a `make_chart` prompt that walks
search, schema, validate, render and describe. `render_figure` and `describe_figure` need
Chromium: run `npx playwright install chromium` once.

In clients that support [MCP Apps](https://modelcontextprotocol.io/docs/extensions/apps),
`render_figure` also shows the chart live in the conversation: hover, zoom and the legend work,
and the PNG is what the model sees. The view inlines the script-tag build and follows
[the CSP guide without blob URLs](./csp#without-blob-urls): text is typeset on the main thread,
and the only origin it declares is `https://cdn.jsdelivr.net`, for the default font. It draws
the figure with `config.untrusted: true`.

### Claude Code

```sh
claude mcp add holochart -- npx -y @mk7s/holochart-mcp
```

### Claude Desktop, Cursor and other clients

Add the server to the client's MCP configuration (`claude_desktop_config.json`,
`.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "holochart": { "command": "npx", "args": ["-y", "@mk7s/holochart-mcp"] }
  }
}
```

### VS Code

In `.vscode/mcp.json`:

```json
{
  "servers": {
    "holochart": { "type": "stdio", "command": "npx", "args": ["-y", "@mk7s/holochart-mcp"] }
  }
}
```

### Over HTTP

```sh
npx @mk7s/holochart-mcp --http --port 3333
```

serves streamable HTTP at `http://127.0.0.1:3333/mcp`. It listens on localhost only and refuses
requests whose `Host` header names another site; `--host` exposes it, so put it behind your own
authentication first. `--offline` stops it fetching docs pages from this site.

## Skills and editor rules

The figure model, the validate–render–describe loop, recipes, common mistakes and the issue codes,
in the form each assistant reads. They are generated from these docs, so they change with them.

| For                       | File                                                                                   | Put it in                                  |
| ------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------ |
| Claude Code               | [`SKILL.md`](https://mk7s.dev/holochart/agents/SKILL.md)                               | `.claude/skills/holochart/SKILL.md`        |
| Cursor                    | [`holochart.mdc`](https://mk7s.dev/holochart/agents/holochart.mdc)                     | `.cursor/rules/holochart.mdc`              |
| GitHub Copilot            | [`copilot-instructions.md`](https://mk7s.dev/holochart/agents/copilot-instructions.md) | `.github/copilot-instructions.md` (append) |
| Codex, Jules, other tools | [`AGENTS.md`](https://mk7s.dev/holochart/agents/AGENTS.md)                             | a section of your project's `AGENTS.md`    |

In Claude Code, the plugin installs the skill and the MCP server together:

```sh
/plugin marketplace add holochart/holochart
/plugin install holochart@holochart
```

## Figures from a model are untrusted

A figure a model wrote, or one from a page a model read, can hold anything. In the browser, turn
on `config.untrusted` after any config that came with the figure:

```ts
createChart(el, { ...figure, config: { ...figure.config, untrusted: true } });
```

Holochart then rejects figures past its size limits, removes links from text, and loads images,
basemaps and [datasets](/fundamentals/data-formats#datasets-from-a-url) only from `data:` URLs and `config.allowedOrigins`. The CLI and the MCP server do
this for every figure. See [Figures from a model](./csp#figures-from-a-model).
