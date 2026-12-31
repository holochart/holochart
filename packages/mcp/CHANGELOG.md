# @mk7s/holochart-mcp

## 0.1.0-alpha.3

### Patch Changes

- a3882c4: `search_examples` and the `holochart://examples/{id}` resources return working figures for most
  gallery examples, as they were meant to: published versions had left every figure out. Each result
  also links a `thumbnail` picture. The same index is served with the docs as `examples.json`.
- Updated dependencies [10b2b8a]
- Updated dependencies [b12c188]
- Updated dependencies [ddbbb7a]
- Updated dependencies [20efa27]
- Updated dependencies [2eff345]
- Updated dependencies [2823ad6]
- Updated dependencies [0d2472d]
- Updated dependencies [392c1b1]
- Updated dependencies [e534a97]
- Updated dependencies [b060586]
- Updated dependencies [9197789]
- Updated dependencies [01b2a51]
- Updated dependencies [d0a2cf6]
- Updated dependencies [b060586]
- Updated dependencies [b220b03]
- Updated dependencies [cafb836]
- Updated dependencies [bbdc3a7]
- Updated dependencies [f363a52]
- Updated dependencies [b61a77d]
- Updated dependencies [c07e205]
- Updated dependencies [2c93cfc]
- Updated dependencies [ca68ed7]
- Updated dependencies [feb59e6]
  - @mk7s/holochart-core@0.1.0-alpha.3
  - @mk7s/holochart-export@0.1.0-alpha.3

## 0.1.0-alpha.2

### Patch Changes

- 8623771: Fix the MCP server and CLI: `convert_plotly_figure` and `validate_figure` return typed arrays as JSON that the other tools can read, `share_chart` and `holochart share` accept an Express spec, a request for `//` no longer ends `holochart-mcp --http`, and the server reports its package version.
- Updated dependencies [8623771]
  - @mk7s/holochart-export@0.1.0-alpha.2
  - @mk7s/holochart-core@0.1.0-alpha.2

## 0.1.0-alpha.1

### Patch Changes

- 30a8f21: BREAKING: `holochart.iife.min.js` now carries the basic traces only (scatter, bar, pie, table and
  the other `traces-basic` types) and is about a quarter smaller. It loads the statistics,
  scientific, hierarchy and financial traces from `holochart-stats`, `-sci`, `-hier` and
  `-finance.iife.min.js` next to it the first time a figure uses one, and Express from
  `holochart-express.iife.min.js`. If you host the script yourself, copy those files with it.
  `Holochart.histogram`, `Holochart.express` and the other family members are set once their
  script has loaded: call `await Holochart.preload(['histogram', 'express'])` before using them
  directly, which also starts the download early. For one self-contained file (offline pages,
  strict CSPs that block extra scripts), use `holochart-all.iife.min.js`, which has every trace,
  the fonts, the geo data and the workers inside. The headless exporter, the MCP App and the
  notebook widget include the family scripts themselves. The ESM build is unchanged.
- 50a0a7d: Add an optional accessible poster to the PNG returned by `render_figure`. Request it with
  `poster: true` and copy `structuredContent.posterHtml` into a `<holo-chart>` element.
- d03b4b5: Close several ways past `config.untrusted`:

  - No link in an untrusted chart opens, including one put together from parts after the guard ran
    (`<a` in a `hovertemplate` and `href=…>` in the data it shows). Pointer events carry a new
    optional `openLinks`, `false` in an untrusted chart. Link removal can no longer be undone by
    splitting a tag around another (`<<a>a href=…>`), and decision-tree card links are removed.
  - A template's `imagedefaults.source` and a style rule's `marker.image` are checked against
    `config.allowedOrigins`, and style rules with a `regex` condition are removed.
  - Hover labels use only colors that parse as colors: a per-point `url(…)` no longer reaches their
    CSS, in any chart.
  - Stripping tags from legend titles, accessible text and parcats labels, and naming sliders and
    table cells, no longer take time that grows with the square of the text's length.
  - The MCP App draws a model's figure with no allowed origins of the model's own.

- Updated dependencies [fef6ffb]
- Updated dependencies [1e70c90]
- Updated dependencies [2a0c734]
- Updated dependencies [84e9868]
- Updated dependencies [30a8f21]
- Updated dependencies [85391f5]
- Updated dependencies [08a07fc]
- Updated dependencies [2f42238]
- Updated dependencies [d6f0226]
- Updated dependencies [848c3ca]
- Updated dependencies [0a68bb7]
- Updated dependencies [da08ec8]
- Updated dependencies [41a9908]
- Updated dependencies [c829ef3]
- Updated dependencies [41a9908]
- Updated dependencies [fef6ffb]
- Updated dependencies [d0b9e2b]
- Updated dependencies [41a9908]
- Updated dependencies [15e0d2c]
- Updated dependencies [8321dc8]
- Updated dependencies [6a19e15]
- Updated dependencies [1ef2ef8]
- Updated dependencies [574597b]
- Updated dependencies [f72b79c]
- Updated dependencies [d656fc9]
- Updated dependencies [ec50f24]
- Updated dependencies [41a9908]
- Updated dependencies [ba5714f]
- Updated dependencies [5cced31]
- Updated dependencies [41a9908]
- Updated dependencies [12ef5b0]
- Updated dependencies [f84ffda]
- Updated dependencies [fef6ffb]
- Updated dependencies [fef6ffb]
- Updated dependencies [fef6ffb]
- Updated dependencies [18c2d9a]
- Updated dependencies [23092f7]
- Updated dependencies [2e429bd]
- Updated dependencies [26a4ff0]
- Updated dependencies [95760df]
- Updated dependencies [3b3375f]
- Updated dependencies [b9889c4]
- Updated dependencies [d03b4b5]
- Updated dependencies [41a9908]
  - @mk7s/holochart-core@0.1.0-alpha.1
  - @mk7s/holochart-export@0.1.0-alpha.1
