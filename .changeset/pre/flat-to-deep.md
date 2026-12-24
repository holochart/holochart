---
'@mk7s/holochart-core': minor
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-traces-3d': minor
'@mk7s/holochart': minor
---

Animated transitions between 2D, 2.5D and 3D.

- When a transition replaces a `scatter` with a `scatter3d` of the same points, the chart
  morphs. The 3D scene starts looking straight down, matching the 2D chart, then orbits to its
  own camera while the points rise to their z. The way back runs in reverse, then swaps the
  2D chart in. Lines morph too. The transition can come from `react` with a
  `layout.transition` or from a frame.
- `depth` is animatable, in px or as a percentage.
- The 2.5D view (`layout.view3d`) now animates alongside trace attributes, outside
  `ordering`, so extruded shapes rise while the plot tilts.

`ComponentView.layoutTweens` gets a third argument, a `LayoutTweenContext` with the target
traces and the subplots turning between flat and 3D (`FlatMorph`).

New examples: `view3d/flat-to-deep`, `view3d/line-to-helix` and `view3d/heatmap-rise`. They
sit in a new "From flat to deep" section of the 3D gallery.
