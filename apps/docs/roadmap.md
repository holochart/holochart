---
title: Roadmap
description: What Holochart has released, what it is working on next, and what is planned after that.
status: complete
---

# Roadmap

Holochart is in alpha. `0.1.0-alpha.0` is on npm, as a set of packages that share one version; the
[changelog](/changelog) lists what each release contains.

## What is released

Rows that say which version they ship in are built and documented on this site, but not on npm yet.

| Area              | In the alpha                                                                                                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Chart types       | 40 trace types: Plotly's basic, statistical, scientific, financial, hierarchical and 3D families                                                                                                 |
| Maps              | The [geo subplot](/fundamentals/maps) with every Plotly projection, [`scattergeo`](/charts/maps/scattergeo), [`choropleth`](/charts/maps/choropleth) and a 3D globe                              |
| Network graphs    | [`graph`](/charts/graphs/graph), [`chord`](/charts/graphs/chord) and [`graph3d`](/charts/graphs/graph3d), which Plotly does not have                                                             |
| 3D                | The [3D scene](/fundamentals/3d-scenes), [materials and lighting](/customization/materials-lighting), extruded 2.5D bars and pies                                                                |
| API               | Plotly's functional API and events, typed figures, the [Express API](/express/) for tabular data                                                                                                 |
| Around the charts | Themes, animation, controls, accessibility, 76 locales, PNG, JPEG and WebP export                                                                                                                |
| Tile maps         | [`scattermap`, `choroplethmap` and `densitymap`](/guides/tile-maps) on MapLibre basemaps <Since inline version="0.1.0-alpha.1" />                                                                |
| Export            | [SVG, PDF and PowerPoint](/guides/export), and a command line and Node API that render without a window <Since inline version="0.1.0-alpha.1" />                                                 |
| Web pages         | The [`<holo-chart>` element](/guides/frameworks#web-component), editable and linked charts <Since inline version="0.1.0-alpha.1" />                                                              |
| Large data        | Calculation off the main thread, and [density drawing](/guides/performance#millions-of-points-marker-aggregate) for very large scatters <Since inline version="0.1.0-alpha.1" />                 |
| AI agents         | An [MCP server](/guides/ai-agents) that validates, renders and describes figures <Since inline version="0.1.0-alpha.1" />                                                                        |
| Python            | The [notebook bridge](/guides/notebooks) `holochart-py`, with events back to Python and [Streamlit, Dash, marimo and Panel](/python/apps) components. It is built and tested but not on PyPI yet |

Maps and network graphs are in packages of their own that the full bundle leaves out, so an app
that draws neither pays nothing for them.

Holochart draws with WebGL 2 only. It has no
<!-- claim:missing-charts-or -->ternary, Smith, carpet or quiver charts<!-- /claim --> yet.

## What comes next

[backlog.md](https://github.com/holochart/holochart/blob/main/backlog.md) is the list of open work,
in order. In short:

- **Publish it:** review what is built, then the next alpha on npm and the first release on PyPI.
- **Prove it:** benchmarks from an idle machine, real browsers and devices, and an accessibility
  audit with people who use screen readers.
- **Make it smaller and faster:** smaller scripts and imports, and quicker first draws.
- **A stable plugin API** that third-party chart types can rely on.
- **Closer to Plotly:** ternary and quiver charts, and the attributes its own test charts need.

There are no plans for React, Vue, Svelte or Angular wrappers for now; `<holo-chart>` works in any
framework that renders HTML.

None of this has a date. APIs can change between 0.x releases; the
[versioning policy](https://github.com/holochart/holochart/blob/main/docs/release/versioning.md)
says how.

## How it got here

Holochart was built in milestones, each closed by a review against its criteria. The milestone
numbers below are not version numbers: all packages share one version, which started at
`0.1.0-alpha.0`.

| Milestone                  | Theme                                                     | Status |
| -------------------------- | --------------------------------------------------------- | ------ |
| M0: Foundation             | Repo, spikes, figure model, schema, GPU primitives        | Closed |
| M1: First Plot             | Scatter, line, and bar with axes, legend, hover, and zoom | Closed |
| M2: Basic Charts Complete  | Every basic chart type, themes, gallery                   | Closed |
| M3: Statistical            | Distributions, multivariate charts, animation, Express    | Closed |
| M4: Scientific & Financial | Heatmaps, contours, polar, financial charts               | Closed |
| M5: Hierarchical & Flow    | Sunburst, treemap, icicle, sankey                         | Closed |
| M6: 3D                     | 3D scenes and all 3D traces, materials, extrusion         | Closed |

Projected maps, network graphs and the Python bridge were planned for after 1.0 and were built
ahead of it. The original plan, with every epic and story, is in
[plan.md](https://github.com/holochart/holochart/blob/main/docs/legacy/plan.md).
