---
'@mk7s/holochart-traces-3d': minor
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-components': minor
'@mk7s/holochart': minor
---

More 3D charts look the way Plotly draws them:

- `surface` grids of fewer than 120 points along an axis are refined on the GPU, so colors, shading
  and contour lines are smooth. Hover still reports the points of your data.
- A see-through surface that folds over itself shows its nearest layer.
- `scatter3d` shows a second colorbar when the line and the markers both have one. A trace module's
  `colorbar` hook can return more than one through the new `next` field of `ColorbarSpec`.
- Points past the end of a short `marker.color`, `line.color` or `marker.symbol` list are `#444` and
  round, instead of repeating the last entry.
- In Plotly's look, the legend draws lines up to 10 px wide.
