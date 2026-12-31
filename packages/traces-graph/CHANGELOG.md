# @mk7s/holochart-traces-graph

## 0.1.0-alpha.3

### Minor Changes

- 8397c4d: A group of a `graph` or `graph3d` trace that is hidden through the legend no longer takes part in the layout: the nodes that are left are placed as if the figure had no others, and the axes fit them. Large layered graphs with many cycles are laid out in about half the time and draw narrower: their longest links run straight over the middle of the drawing.
- f363a52: `hovertemplatefallback` and `texttemplatefallback` set the text shown for a template variable that
  has no value, on every chart type and on shape labels; `false` keeps the variable as written. As in
  Plotly, the default is `-`: text labels left a gap before, and the hover labels of Sankey, chord
  and network links and nodes showed the variable's name. The runtime's `formatTemplate` has the same
  default.

  Colorbars take `tickformatstops` and `labelalias`.

- feb59e6: The fonts of every chart type and of hover labels take all of Plotly's font attributes: `weight`,
  `style`, `variant`, `textcase`, `lineposition` and `shadow`, with one value per label where Plotly
  allows it. Unified hover labels list the points of a legend group together under the group's title,
  in `hoverlabel.grouptitlefont`, and traces take `hoverlabel.showarrow`.

### Patch Changes

- d656fb9: `scatter` draws arrows along a line: `marker.angleref: 'previous'` turns each marker away from the
  point before it, `marker.standoff` moves it back from its point, and `line.backoff` ends the line
  before it. By default a line now ends at the back of `arrow` symbols, as in Plotly.

  The `arrow` and `arrow-wide` symbols have the shape and size of Plotly's (they were wider); the
  arrowheads of directed `graph` links use the same symbol. The legend shows a marker at its
  `marker.angle`.

- 03b296a: The trace packages ship a file per chart type, so an app downloads less. With
  `@mk7s/holochart/auto`, a bar chart no longer brings scatter and pie, and a heatmap page went from
  303 to 191 kB gzipped. `@mk7s/holochart/core` with `@mk7s/holochart/heatmap` went from 203 to 161 kB.
- Updated dependencies [d656fb9]
- Updated dependencies [10b2b8a]
- Updated dependencies [b12c188]
- Updated dependencies [99a1b2b]
- Updated dependencies [ddbbb7a]
- Updated dependencies [20efa27]
- Updated dependencies [e2d0114]
- Updated dependencies [4eef871]
- Updated dependencies [03b296a]
- Updated dependencies [3b5627d]
- Updated dependencies [2eff345]
- Updated dependencies [2823ad6]
- Updated dependencies [0d2472d]
- Updated dependencies [392c1b1]
- Updated dependencies [e534a97]
- Updated dependencies [1f9810b]
- Updated dependencies [bdfcc17]
- Updated dependencies [99a1b2b]
- Updated dependencies [bec93e1]
- Updated dependencies [b060586]
- Updated dependencies [9197789]
- Updated dependencies [f5ebb5d]
- Updated dependencies [01b2a51]
- Updated dependencies [d0a2cf6]
- Updated dependencies [b060586]
- Updated dependencies [1f9810b]
- Updated dependencies [b220b03]
- Updated dependencies [cafb836]
- Updated dependencies [42b5b40]
- Updated dependencies [bbdc3a7]
- Updated dependencies [f363a52]
- Updated dependencies [b61a77d]
- Updated dependencies [c07e205]
- Updated dependencies [2c93cfc]
- Updated dependencies [ca68ed7]
- Updated dependencies [feb59e6]
  - @mk7s/holochart-render@0.1.0-alpha.3
  - @mk7s/holochart-runtime@0.1.0-alpha.3
  - @mk7s/holochart-traces-basic@0.1.0-alpha.3
  - @mk7s/holochart-core@0.1.0-alpha.3
  - @mk7s/holochart-traces-3d@0.1.0-alpha.3

## 0.1.0-alpha.2

### Patch Changes

- Updated dependencies [e33d9b7]
- Updated dependencies [60c0e3c]
- Updated dependencies [933fad8]
- Updated dependencies [5d7a011]
- Updated dependencies [7d7cf21]
- Updated dependencies [a63f603]
- Updated dependencies [cbabab6]
- Updated dependencies [db99c5c]
- Updated dependencies [5e6c4fb]
- Updated dependencies [e8ce81a]
- Updated dependencies [2687c2e]
  - @mk7s/holochart-render@0.1.0-alpha.2
  - @mk7s/holochart-traces-basic@0.1.0-alpha.2
  - @mk7s/holochart-runtime@0.1.0-alpha.2
  - @mk7s/holochart-traces-3d@0.1.0-alpha.2
  - @mk7s/holochart-core@0.1.0-alpha.2

## 0.1.0-alpha.1

### Minor Changes

- 41a9908: New `decisiontree` trace (ADR-030), behind `@mk7s/holochart/decisiontree`: a top-down tree of
  HTML cards from `ids` / `labels` / `parents`, each with an id, a kind, a status badge, a body,
  details, a note, a link and a progress bar, joined by S-curved links labeled with the condition
  that leads to each node. The status colors outlines, badges and links (`statusColors`): red and
  dashed for a branch not taken, green when finished, amber in progress, plus waiting, queued and
  failed. Cards keep their natural size and a larger tree scrolls; clicks, Enter and pointing emit
  `click`, `hover` and `unhover`; image exports include the cards.

  Traces can now draw real DOM: `TracePlotContext.domLayer()` gives a trace an element over its
  domain that the runtime places and removes, and `TraceView.paintExport()` paints it into image
  exports. The runtime also exports `appendRichText`. All three are experimental.

- bc081d1: Use the layout worker automatically for large 2D graphs. Set `worker: false` on the trace or
  `config.worker: false` on the figure to keep layout on the main thread. Small graphs and other
  traces retain their previous default behavior.

### Patch Changes

- e029b98: Reuse the graph link hover grid when dragging a node changes a small set of links. Hover checks moved links against their current positions and continues to use the grid for the other links.
- 4fd1e5a: Prepare the link hover index for large graph traces off the main thread when worker calculation is enabled. For a self-hosted layout worker, serve the new `link-index-worker.js` companion beside `layout-worker.js`.
- 2f463dd: Keep graph links interactive while a layout moves. Worker-enabled graphs can query a nearby
  frame's hover grid and check hits against the current paths. Larger moves use a direct scan
  while the worker prepares a fresh grid.
- fef6ffb: Add wide-form series to Express and an `auto` template that follows light and dark mode. Add
  geo zoom and reset buttons, and opt-in modebar actions to copy a PNG or download plotted data as
  CSV. Share one color scale and range between heatmaps, contours and markers on the same color
  axis. Make keyboard and programmatic hover highlight hierarchy and graph marks where pointer
  hover already highlights them.
- 23092f7: An axis that `matches` another no longer keeps a `range` or `categoryarray` that only its own template gives when the axis it matches has none: the group autoranges, as it was already drawn, and the full layout stays the same when it is fed back in. It used to come back with the template's range copied to the matched axis.

  Radial tree layout: two siblings no longer land on top of each other on a full circle when nothing else on their ring takes any angle (nodes without a size and `subtreesep: 0`). With a `subtreesep` close to 0 the ring is no longer pushed far out to pull them apart.

- d36e8c3: Support three.js 0.187: the `three` peer range (and `@types/three`'s, where declared) is now
  `>=0.180.0 <0.188.0`, tested with 0.187.0. The classic 3D add-on keeps sharing the main script's
  three.js with 0.187.

  With three 0.187, charts sharing one renderer no longer keep a removed 3D scene's shadow map alive:
  three now frees a render target's depth texture without a `dispose` event, and Holochart's
  shared-texture bookkeeping held on to it.

- Updated dependencies [41a9908]
- Updated dependencies [fef6ffb]
- Updated dependencies [384ed70]
- Updated dependencies [563534e]
- Updated dependencies [c411b4c]
- Updated dependencies [1e70c90]
- Updated dependencies [41a9908]
- Updated dependencies [2a0c734]
- Updated dependencies [41a9908]
- Updated dependencies [41a9908]
- Updated dependencies [aaccbae]
- Updated dependencies [7dc4b81]
- Updated dependencies [7570dcc]
- Updated dependencies [2f42238]
- Updated dependencies [41a9908]
- Updated dependencies [d6f0226]
- Updated dependencies [134fa8a]
- Updated dependencies [82637f4]
- Updated dependencies [cc55c31]
- Updated dependencies [467f19a]
- Updated dependencies [ce7a7cc]
- Updated dependencies [0362b32]
- Updated dependencies [a8be2be]
- Updated dependencies [41a9908]
- Updated dependencies [2b5e041]
- Updated dependencies [d17110f]
- Updated dependencies [630c3e0]
- Updated dependencies [c829ef3]
- Updated dependencies [41a9908]
- Updated dependencies [c3c31fc]
- Updated dependencies [8930136]
- Updated dependencies [fef6ffb]
- Updated dependencies [fef6ffb]
- Updated dependencies [d0b9e2b]
- Updated dependencies [41a9908]
- Updated dependencies [73677e3]
- Updated dependencies [41a9908]
- Updated dependencies [8321dc8]
- Updated dependencies [574597b]
- Updated dependencies [f72b79c]
- Updated dependencies [d656fc9]
- Updated dependencies [41a9908]
- Updated dependencies [ffd0ee7]
- Updated dependencies [ba5714f]
- Updated dependencies [41a9908]
- Updated dependencies [41a9908]
- Updated dependencies [0762c09]
- Updated dependencies [e29b8b0]
- Updated dependencies [41a9908]
- Updated dependencies [6a3f817]
- Updated dependencies [f95d3aa]
- Updated dependencies [e486ec5]
- Updated dependencies [fef6ffb]
- Updated dependencies [fef6ffb]
- Updated dependencies [fef6ffb]
- Updated dependencies [18c2d9a]
- Updated dependencies [41a9908]
- Updated dependencies [e3fc8d3]
- Updated dependencies [950ce63]
- Updated dependencies [a78e155]
- Updated dependencies [98304d5]
- Updated dependencies [23092f7]
- Updated dependencies [fef6ffb]
- Updated dependencies [661d875]
- Updated dependencies [2f42238]
- Updated dependencies [3c0c111]
- Updated dependencies [41a9908]
- Updated dependencies [41a9908]
- Updated dependencies [41a9908]
- Updated dependencies [48ce8c4]
- Updated dependencies [2e429bd]
- Updated dependencies [41a9908]
- Updated dependencies [41a9908]
- Updated dependencies [2f66845]
- Updated dependencies [741b016]
- Updated dependencies [26a4ff0]
- Updated dependencies [d36e8c3]
- Updated dependencies [95760df]
- Updated dependencies [3b3375f]
- Updated dependencies [07419cf]
- Updated dependencies [9f73027]
- Updated dependencies [0428bb3]
- Updated dependencies [091c7fd]
- Updated dependencies [704f9e9]
- Updated dependencies [86de715]
- Updated dependencies [d03b4b5]
- Updated dependencies [41a9908]
- Updated dependencies [827af57]
- Updated dependencies [c4e9202]
- Updated dependencies [fef6ffb]
- Updated dependencies [b25316d]
  - @mk7s/holochart-render@0.1.0-alpha.1
  - @mk7s/holochart-traces-3d@0.1.0-alpha.1
  - @mk7s/holochart-core@0.1.0-alpha.1
  - @mk7s/holochart-traces-basic@0.1.0-alpha.1
  - @mk7s/holochart-runtime@0.1.0-alpha.1

## 0.1.0-alpha.0

### Minor Changes

- 0ef6845: Express gains three network functions (experimental), which plotly.express does not have: `hx.graph`, `hx.chord` and `hx.adjacencyMatrix`. They read an edge table, one row per link with the ids of its two ends (`source`, `target`, `weight`), and an optional node table (`nodes`, matched by `id`) for labels, colors, sizes, symbols, positions and hover text. `color` groups the nodes, with one color and legend item per value, or maps a numeric column through a colorscale; `size` takes a column or `'degree'`; `directed` draws arrowheads; `arrangement` picks the layout of a `graph`, with its options under the trace's own names (`force`, `layered`, `tree`, `arc`, `hive`). `hx.chord` also takes a square matrix. `hx.adjacencyMatrix` draws the network as a heatmap with rows and columns sorted by `order` (`'input'`, `'degree'`, `'group'`, `'community'` or a list of node indices), so that clusters show as blocks on the diagonal.

  The functions only build figures, so Express still depends on no trace package. Drawing a `graph` or a `chord` needs the graph package registered: `import '@mk7s/holochart/graph'`.

  `@mk7s/holochart-traces-graph` now exports its data helpers: the adapters `fromEdgeList`, `fromAdjacencyMatrix`, `fromNodeLink` (networkx, d3, graphology and Cytoscape JSON) and `fromDot` (a Graphviz subset), which return the `node` and `link` containers of a trace, and the measures `degrees`, `connectedComponents`, `louvain`, `modularity` and `adjacencyMatrix`. The Express functions take an adapter's result in place of the edge table, and a measure as a node column: `hx.adjacencyMatrix(network, { color: louvain(network), order: 'community' })`.

- 0ef6845: Network graphs. The new package `@mk7s/holochart-traces-graph` has the `graph` trace, which Plotly does not have: nodes (`node.label`, `x`, `y`, `size`, `color`, `symbol`, `group`) and the links between them (`link.source`, `target`, `value`, `color`, `width`, `dash`, `arrow`), shaped like sankey's so the same data feeds both, or the `ids` / `labels` / `parents` of the hierarchical traces. Links can have arrowheads, which stop at the edge of their node, parallel links curve apart and a self-link is a loop. Nodes are markers, sized by `node.size` or by their number of links (`node.sizeby`), or boxes around their labels (`node.shape: 'box'`). Labels are culled where they collide: the most connected nodes keep theirs and the rest appear on zoom. Nodes are colored by group, with one legend item per group, or by value, with a colorbar. Hover works on nodes and links, and box and lasso selection on nodes.

  `arrangement` says where the nodes go. `'preset'` takes `node.x` and `node.y` as data on the trace's axes, so a network can sit over a scatter, on date or log axes. Every other value computes the positions, with a deterministic layout that is also exported as a pure function over typed arrays, and each has an option container of its name:

  - `'force'` (the default without positions; `force`): a force-directed layout, as springs and repulsion (`force.algorithm: 'spring'`) or ForceAtlas2. Nodes with an `x` and a `y` are pinned; when every node has an `x` and none a `y`, the x axis stays a real axis and the layout only moves the nodes along y (a timeline). `force.simulate: true` shows the layout settling and ends on the same picture; it is skipped under `prefers-reduced-motion` and for graphs of more than 2,000 nodes or 10,000 links.
  - `'layered'` (`layered`): a directed graph in layers (`rankdir`, `ranksep`, `nodesep`, `ranker`), with links routed as splines, polylines or right angles (`routing`). Labelled nodes are boxes and links have arrowheads by default; `layered.clusters` frames the nodes of each group under its name; the links of a cyclic graph that had to be turned around are drawn in the `link.secondary` style (dashed).
  - `'tree'`, `'radial'`, `'dendrogram'` (`tree`): a tidy tree, the same tree on rings, and a tree with its leaves on one line and its nodes at the heights `node.value` gives, on a visible axis. They take `ids` / `labels` / `parents` or `node` / `link`; links that are not part of the tree are drawn in the `link.secondary` style. A click on a node that has children folds or unfolds its subtree: the chart restyles `tree.collapsed` and the tree moves to its new shape.
  - `'arc'` (`arc`) and `'hive'` (`hive`): an arc diagram and a hive plot.
  - `'circular'` and `'grid'`, and `'custom'`, which runs a layout the app registered with `registerGraphLayout(name, layout)`.

  New with them: `node.value` (a number per node: a dendrogram's heights, `tree.sort`, `hive.position`, `%{value}` in hover labels) and `link.secondary` (`dash`, `opacity`, `color`). Labels have room where the arrangement leaves some (`node.textposition: 'auto'`): along the radius of a radial tree, upright under an arc diagram or the leaves of a dendrogram. Box nodes of a computed arrangement shrink with the axes, text included, when the diagram is larger than the plot area.

  The trace is cartesian: it draws on its `xaxis` and `yaxis`, so zoom, pan, selection, `uirevision`, subplots and image export work as for a scatter. With a computed arrangement the axes are hidden, unless another trace shows them or the figure sets `visible`, and locked to one scale (a tidy tree and a dendrogram fill the plot area along each axis instead).

  The full bundle does not include it, so an app without a graph downloads no graph code. Add it with one import; `@mk7s/holochart` depends on the package, so there is nothing more to install:

  ```ts
  import * as Holochart from '@mk7s/holochart';
  import '@mk7s/holochart/graph';
  ```

  `@mk7s/holochart/graph` registers the package and re-exports it. A partial bundle registers it like any trace package: `register(...tracesGraph)`. A `graph` trace on a chart without the package is hidden, and the error names the package and that import. The script-tag build has no graphs yet.

  For trace authors (core, experimental): a trace module can give `axisHints(trace)`, which returns a `TraceAxisHints`: `hide` (the axes, or with `'x'` / `'y'` that axis, default to `visible: false` unless another trace is on them), `equal` (the y axis defaults to `scaleanchor` on the trace's x axis), `reverse` (`'x'` or `'y'`: that axis defaults to `autorange: 'reversed'`), and `x` / `y` (the data the trace puts on its axes when that is not its `x` / `y` attribute, for axis type detection).

- 0ef6845: More network graphs: two more trace types in `@mk7s/holochart-traces-graph`, interaction, accessibility and large graphs.

  - **`chord`**: a chord diagram, which Plotly does not have. Flows between nodes as ribbons inside a ring, from the `node` / `link` containers of `graph` and `sankey` or from a square `matrix` with `labels`. `directed` ribbons can end in an arrowhead (`link.arrowlen`), `node.group` adds an outer ring of groups, ribbons are colored by their source, their target or a gradient (`link.colorsource`), and a hover keeps the ribbons of one node. It is placed by `domain`.
  - **`graph3d`**: the `graph` model in a 3D `scene`: a force layout in three dimensions, `'layered'` with one plane per rank, or `'preset'` positions on the scene's axes. Nodes are lit spheres or sprites, links lines or tubes with cone arrowheads, parallel links fan out and a self-link is a ring. Nodes and links are picked on the GPU. Register it with `tracesGraph3d`, which brings the scene; `tracesGraph` alone bundles no 3D code. `import '@mk7s/holochart/graph'` registers both.
  - **Interaction** (`graph`): a hover highlights a node's neighbourhood (`highlight.hops`, `direction`, `dim`, `color`, `nodes`), and two selected nodes highlight a shortest path between them (`highlight.path`, `pathweight`, `pathdirected`; `graphPath(trace)` returns it). Nodes can be dragged under `'preset'` and `'force'` (`node.draggable`): the release restyles `node.x` / `node.y`, which pins a node of a force layout, and a double-click releases it; with `force.simulate` the layout reacts while a node is dragged. `force.start` continues a layout from given positions. Selection points list the links among the selected nodes, and `%{neighbors}` is a hover template variable.
  - **Large graphs** (`graph`): `worker: 'auto' | true` (or `config.worker`) runs the layout in the package's layout worker, `dist/layout-worker.js`, and draws the nodes while they settle; where a worker cannot start, the same code runs on the main thread in slices. `lod` leaves labels, arrowheads and node outlines out of a large graph until a zoom makes them readable, and fades links by how densely they cover the plot. `link.bundle` bundles links (`'hierarchical'` through the nodes' groups, `'force'` for graphs without groups). Exported for apps that lay graphs out themselves: `layoutInWorker`, `setGraphWorkerUrl`, `bundleLinks`.
  - **Accessibility**: the description of a graph names its most-connected nodes, its connected components and its groups, and its data table is the list of links. Arrow keys move from a node along its links (siblings, parent and child in a tree; rank by rank in a layered graph), and Enter folds a tree node. Five new announcement sentences and `Folded.` are translated in the ten locales.

  For trace authors (experimental): `TracePlotContext.recalc()` asks for a second calc pass without a change of the figure (a layout that arrived); `HoverPoint.selects` names the points a click on this one selects; `eventData` gets the selection as a fourth argument; `KeyboardPoint.click` lets Enter reach the click handling of a cartesian trace that handles clicks itself; `KeyboardStops.locate` re-finds the cursor in stops built on demand. `TraceAxisHints` gains `z`, and a 3D scene whose traces all hide their axes hides its own and starts with a closer camera.

### Patch Changes

- Updated dependencies [51001c1]
- Updated dependencies [2e457f5]
- Updated dependencies [f257a14]
- Updated dependencies [d68fbf4]
- Updated dependencies [44953a7]
- Updated dependencies [0ef6845]
- Updated dependencies [0ef6845]
- Updated dependencies [0ef6845]
- Updated dependencies [7227276]
- Updated dependencies [f576f33]
- Updated dependencies [3a7fb9b]
- Updated dependencies [7227276]
- Updated dependencies [e7c92ca]
- Updated dependencies [8f614fa]
- Updated dependencies [0ef6845]
- Updated dependencies [d708828]
  - @mk7s/holochart-traces-3d@0.1.0-alpha.0
  - @mk7s/holochart-runtime@0.1.0-alpha.0
  - @mk7s/holochart-core@0.1.0-alpha.0
  - @mk7s/holochart-render@0.1.0-alpha.0
  - @mk7s/holochart-traces-basic@0.1.0-alpha.0
