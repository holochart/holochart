---
title: Why Holochart
description: When Holochart is the better choice than plotly.js, d3, Chart.js or ECharts, when it is not, and the measurements behind each claim.
status: complete
reviewed: 2026-12-06
---

# Why Holochart

Holochart reads Plotly's figures and draws every chart with one GPU pipeline. That makes trying
it cheap for a Plotly user, but it is not a reason to switch. These are, each with the evidence
for it. Where another library is the better choice, this page says so too.

## Five reasons

### 1. Large and live data without a mode switch

Every Holochart trace is drawn with instanced GPU primitives: there is no SVG version and no
separate WebGL trace type to switch to when the data grows. A scatter of ten thousand points and
one of ten million are the same trace with the same hover, selection and styling.

Medians of three runs on 2026-12-06: Google Chrome 157 on Linux with a Radeon RX 9070 XT, on a
machine that was busy with other work, which slows every library. First draw, then frame rate
while panning (3D: orbiting) with the mouse:

| Chart                        | Holochart          | plotly.js, SVG | plotly.js, WebGL trace        | d3, SVG        | d3, Canvas 2D         |
| ---------------------------- | ------------------ | -------------- | ----------------------------- | -------------- | --------------------- |
| Scatter, 100,000 points      | 407 ms, 44 fps     | 3.3 s, 7 fps   | 475 ms, 55 fps                | 850 ms, 20 fps | 66 ms, 56 fps         |
| Scatter, 1,000,000 points    | 357 ms, 57 fps     | not attempted  | 3.5 s, 60 fps                 | not attempted  | 627 ms, 5 fps         |
| Scatter, 10,000,000 points   | 2.0 s, 36 fps      | not attempted  | 35 s, 59 fps                  | not attempted  | no response to a drag |
| Candlestick, 50,000 bars     | 284 ms, 60 fps     | 1.1 s, 10 fps  |                               |                |                       |
| 3D scatter, 1,000,000 points | 424 ms, 60 fps     |                | 9.2 s, 57 fps (`scatter3d`)   |                |                       |
| 24 charts on one page        | 567 ms, none blank | 6.9 s          | 1.9 s, 32 WebGL contexts lost |                |                       |

Where Holochart loses: a small chart draws its first frame sooner on a Canvas 2D or SVG chart
(33 ms against 217 ms for 10,000 points: a fixed start-up cost, which barely grows with the
data); the script and
font it loads weigh 769 kB gzipped against 93 kB for d3 (plotly.js: 1,486 kB); and on ten million
points Plotly's WebGL trace pans more smoothly, once it has drawn.

Past a few million points, a cloud of markers is mostly a solid blob.
[`marker.aggregate`](/guides/performance#millions-of-points-marker-aggregate) draws it as a
per-pixel count instead, binned on the GPU as you pan and zoom, and turns back into markers when
you zoom in; hover still finds single points. For live data,
[`streamTrace`](/guides/performance#stream-writer) takes points from a WebSocket, an
`EventSource` or an async iterable and appends them once per frame, with a rolling window and an
x axis that follows. Neither is in the table above yet.

The [comparison benchmark](https://github.com/holochart/holochart/blob/main/docs/perf/comparison.md)
draws the same charts from the same data in Holochart, plotly.js (SVG and WebGL traces) and d3
(SVG and Canvas 2D), and moves them with the same mouse input. Read it for the losses as well:
it lists first where Holochart is behind.

### 2. 2D and 3D are one chart

Any bar, pie, funnel, heatmap or area chart can be extruded and tilted, and a 3D scene shares
the axes, hover, legend and themes of a 2D chart. Plotly's 3D is a separate scene type; d3,
Chart.js and ECharts' core have no 3D. See [2.5D and extrusion](/customization/extrusion-2-5d)
and [3D scenes](/fundamentals/3d-scenes).

### 3. Accessible by default

Every chart gets an accessible name, a generated summary of what it shows ("Revenue rises from
2.1M (Jan) to 3.4M (Dec). It peaks at 3.9M (Oct)."), a data table and keyboard navigation through its
points, in the chart's language. Patterns, a colour-blind-safe palette and high-contrast themes
are built in. No screen reader user has tested it yet, and it has had no outside audit; an audit is
planned before 1.0. See [Accessibility](/guides/accessibility).

### 4. A drop-in for Plotly figures, in JavaScript and in Python

Holochart reads Plotly's `data`, `layout`, `config` and `frames`, with Plotly's attribute names,
function names and event names. `@mk7s/holochart/plotly` keeps even the `Plotly` object, so
moving over can be a change of import ([Coming from Plotly](/getting-started/from-plotly)). In a
notebook, one call makes plotly.py's `fig.show()` draw with Holochart
([Python](/python/); installed from a clone of the repository until the package is on PyPI). The [compatibility table](/reference/plotly-compat) lists every attribute
that is supported, partial or missing.

### 5. Figures an agent can write and check

A figure is plain JSON, so an AI agent or a server can write it, store it and send it.
`validate()` reports every problem with its path, the value it expected and a "did you mean"
suggestion; `chart.describe()` returns the chart as text. Datasets with `'@column'` references
and [style rules](/fundamentals/conditional-styling#style-rules) keep figures short and free of
code.

## When not to use Holochart

- **You need every part of a chart as a vector.** Holochart exports SVG and PDF, but 3D scenes,
  heatmaps and images in them are pictures ([Exporting images](/guides/export#editable-svg)). plotly.js, d3 and ECharts' SVG renderer draw
  their 2D charts as SVG to begin with.
- **Some of your users have no WebGL2.** Holochart has no fallback. SVG and Canvas 2D libraries
  draw everywhere.
- **Your charts are few, small and static.** A Canvas 2D or SVG chart draws its first frame
  sooner and downloads less: Holochart loads three.js and compiles shaders before its first
  frame. The benchmark shows the gap.
- **You depend on a part of Plotly's ecosystem that has no Holochart counterpart.** Dash apps can use
  the [Holochart component](/python/apps#dash) in place of `dcc.Graph`.
- **You need a chart type Holochart lacks**: <!-- claim:missing-charts -->Smith, carpet scatter and carpet contour charts<!-- /claim -->.
  See [What is missing](/getting-started/from-plotly#what-is-missing).
- **You need a bespoke, one-off graphic.** d3 can draw anything; Holochart draws its catalogue.
  See [Coming from d3](/getting-started/from-d3#what-you-lose).
- **You need a long track record.** Holochart is in alpha and its API can change between 0.x
  releases.

## Feature matrix

What each library offers itself, without third-party plugins. Measured rows link to the
benchmark; the others link to each library's own documentation.

| Capability                         | Holochart                                | plotly.js                                                       | d3                     | Chart.js                                                         | ECharts                                      |
| ---------------------------------- | ---------------------------------------- | --------------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------- | -------------------------------------------- |
| Rendering                          | WebGL2, every trace                      | SVG; WebGL for some traces ([docs][plotly-webgl])               | What you write         | Canvas 2D                                                        | Canvas or SVG ([docs][echarts-renderer])     |
| Declarative, serializable figure   | Yes (Plotly's format)                    | Yes                                                             | No                     | Mostly (callbacks are code)                                      | Yes                                          |
| 3D charts                          | Yes, and 2D charts extruded or tilted    | Yes, in a separate scene type                                   | No                     | No                                                               | Through the separate ECharts GL extension    |
| Many WebGL charts on one page      | One shared context ([guide][dashboards]) | Browsers allow 8 to 16 contexts per page ([docs][plotly-webgl]) | Not applicable         | Not applicable                                                   | Not applicable                               |
| Generated text description         | Yes, localized ([guide][a11y])           | No                                                              | No                     | No: add ARIA or fallback content yourself ([docs][chartjs-a11y]) | Yes, with `aria.show` ([docs][echarts-aria]) |
| Keyboard navigation of data points | Yes ([guide][a11y])                      | No                                                              | No                     | No                                                               | Not documented                               |
| Pattern fills                      | Yes                                      | Yes                                                             | What you write         | No                                                               | Yes, decals ([docs][echarts-aria])           |
| Vector (SVG) export                | Yes ([guide][export])                    | Yes ([docs][plotly-toimage])                                    | Yes, it is SVG         | No                                                               | With the SVG renderer                        |
| Works without WebGL2               | No                                       | Yes, except WebGL traces                                        | Yes                    | Yes                                                              | Yes                                          |
| Python                             | plotly.py renderer ([docs](/python/))    | plotly.py                                                       | No                     | No                                                               | Third-party                                  |
| Script size                        | [Measured][comparison]                   | [Measured][comparison]                                          | [Measured][comparison] | Not measured                                                     | Not measured                                 |
| License                            | MIT                                      | MIT                                                             | ISC                    | MIT                                                              | Apache 2.0                                   |
| Maturity                           | Alpha (2026)                             | Stable, since 2015                                              | Stable, since 2011     | Stable, since 2013                                               | Stable, since 2013                           |

Rows marked "No" for another library mean the library does not provide it; you can usually build
it yourself. This table is reviewed with every minor release of Holochart. If a cell is wrong,
please [open an issue](https://github.com/holochart/holochart/issues).

## Next steps

- [Coming from Plotly](/getting-started/from-plotly), [from d3](/getting-started/from-d3) or
  [from Chart.js](/getting-started/from-chartjs)
- [Your first chart](/getting-started/first-chart)
- [Performance](/guides/performance): how to get the most out of the GPU

[comparison]: https://github.com/holochart/holochart/blob/main/docs/perf/comparison.md
[dashboards]: /guides/dashboards
[a11y]: /guides/accessibility
[export]: /guides/export#editable-svg
[plotly-webgl]: https://plotly.com/javascript/webgl-vs-svg/
[plotly-toimage]: https://plotly.com/javascript/plotlyjs-function-reference/#plotlytoimage
[echarts-renderer]: https://echarts.apache.org/handbook/en/best-practices/canvas-vs-svg
[echarts-aria]: https://echarts.apache.org/handbook/en/best-practices/aria
[chartjs-a11y]: https://www.chartjs.org/docs/latest/general/accessibility.html
