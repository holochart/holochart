# Agent eval results

How often does an agent get a Holochart chart right? Each report in this folder is one run of
`tools/agent-eval` (backlogv3 V3-AG9), named `<date>-<model>.md`, with the raw results beside it
as `.json`.

A run asks the model for 42 charts (line, bar, scatter, histogram, box, pie and hierarchy,
heatmap, 3D, finance and maps), each a plain-language request with a small table, under three
conditions:

| Condition | What the model gets besides the request                      |
| --------- | ------------------------------------------------------------ |
| `none`    | Nothing: what it already knows of Holochart.                 |
| `llms`    | `llms.txt`, the docs index for agents, in the system prompt. |
| `mcp`     | The Holochart MCP server's tools.                            |

An answer passes when its figure (or Express spec) validates with no errors, has the right trace
types, maps the right columns, draws in headless Chromium, and, where the task says so, its
`insights` show the expected trend, correlation, largest part, highest point or price change.

A task Holochart cannot pass yet carries a `knownGap` note; reports list those separately, and
the self-check fails when one starts passing, so the note gets removed. No task has one today.

## Running it

Check the harness and the tasks with no model (free, offline apart from Chromium):

```bash
pnpm agent-eval --self-check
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
