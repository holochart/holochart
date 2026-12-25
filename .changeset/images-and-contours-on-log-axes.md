---
'@mk7s/holochart-core': patch
'@mk7s/holochart-traces-sci': patch
'@mk7s/holochart-traces-stats': patch
---

- The y axis of an `image` trace is reversed by default even when other traces share it, as in
  Plotly. Set `yaxis.autorange: true` to keep row 0 at the bottom.
- `image` draws on log axes, with its pixels placed in data units. Before, an image that started at
  or below 0, as the default `x0` does, was not drawn.
- `contour` and `histogram2dcontour` interpolate in data units on log axes, as Plotly does, and
  grid points at 0 no longer distort the chart and its automatic range.
