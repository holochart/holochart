# @mk7s/holochart-docs

The docs site at https://mk7s.dev/holochart (VitePress): Markdown pages, the generated reference,
the gallery, the playground and the files for agents (`llms.txt`, the skill, the figure schemas).

How each part works is in the [README](README.md); this file says what to touch and what to run.
Workspace rules are in the [root AGENTS.md](../../AGENTS.md), and open work is in
[backlog-docs.md](../../backlog-docs.md).

## Docs to touch

Pages that usually need a change with the code. Search the docs for the name you changed too.

| You changed                              | Look at                                                                                                                                                                                   |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A new trace type                         | Its page in `charts/` (copy `charts/_template.md`), `charts/index.md`, `sidebar.ts`, "Known deviations" in `reference/plotly-compat.md`, the root `README.md`, `.vitepress/llms-index.md` |
| A trace type's attributes or behavior    | Its chart page, and "Known deviations" when it differs from Plotly or no longer does                                                                                                      |
| Layout, axes, hover, config              | The page in `fundamentals/` or `customization/` that covers it, "Known deviations"                                                                                                        |
| Events, errors and their codes           | `reference/events.md`, `reference/errors.md`                                                                                                                                              |
| Something Plotly has and we lacked       | "Known deviations", `getting-started/from-plotly.md`, `getting-started/why-holochart.md`, `guides/troubleshooting.md`, `roadmap.md`                                                       |
| The API of `createChart` or a chart      | `fundamentals/updating-charts.md`, `guides/typescript.md`. `reference/api/` is generated from TSDoc                                                                                       |
| Express, or a theme or palette           | `express/`, `themes/`, `reference/colorscales.md` (generated tables)                                                                                                                      |
| Export, the CLI, the render service      | `guides/export.md`, `guides/ssr.md`, `guides/hosted-rendering.md`, `guides/ai-agents.md`                                                                                                  |
| The Python package                       | `python/`, `getting-started/python-jupyter.md`, and the notebooks' sources in `examples/notebooks/`                                                                                       |
| Package names, entries, script files     | `getting-started/installation.md`, `getting-started/html.md`, `guides/csp.md`                                                                                                             |
| Speed or size                            | `guides/performance.md`. Its numbers are measurements: change one only with a new run, its date and its machine                                                                           |
| Anything an agent needs to know up front | `.vitepress/llms-index.md` and `.vitepress/agent-skill.md`, then regenerate the skill (below)                                                                                             |

A finished feature on `roadmap.md` moves out of the plans there.

## Which command to run

Run them from the repository root; `docs` stands for `pnpm --filter @mk7s/holochart-docs`.

| You changed                                          | Run                                                                                     |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Any page                                             | `docs lint:pages`, then `docs gen:sources` and `docs quality`                           |
| A TypeScript or Vue file of the site                 | `docs typecheck`, `pnpm test tests/docs`, and look at it with `pnpm run docs`           |
| The attribute schema                                 | `docs gen:reference`, `docs gen:compat`; commit `reference/plotly-compat.md`            |
| Color scales, marker symbols, map projections        | `docs gen:galleries`; commit the pages it changes                                       |
| `llms-index.md`, `agent-skill.md`                    | `node apps/docs/scripts/gen-agent-rules.ts`; commit the skill                           |
| An example's title, description, tags or look        | `pnpm gallery -g <id>`; commit the thumbnail and the manifest                           |
| `release-state.ts`, after a release                  | `docs gen:release`; see [releasing.md](../../docs/release/releasing.md#update-the-docs) |
| `examples/notebooks/*.py`, or the quickstart starter | `docs gen:notebooks` or `docs gen:quickstarts`                                          |

`docs lint:pages` and `docs quality` take seconds. A full `docs build` takes minutes and up to 12 GB
of memory, so leave it to CI unless you changed the build.

## Rules

- Write only what you checked in the code or by running it. Run the snippets you add.
- Don't edit between `generated:…` markers, in `reference/attributes/`, `reference/api/` or
  `public/gallery/`: change the source and regenerate.
- `status: complete` means the page has no gaps. Start a new page as `draft`.
- Link to pages by site path without the base or an extension: `/guides/export#pdf`.
- Fix a wrong claim everywhere it appears: the same sentence is often in the README, a guide and
  `llms-index.md`.
