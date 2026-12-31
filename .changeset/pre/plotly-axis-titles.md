---
'@mk7s/holochart-core': minor
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-components': minor
'@mk7s/holochart-traces-basic': minor
'@mk7s/holochart-traces-stats': minor
'@mk7s/holochart-traces-finance': minor
'@mk7s/holochart': minor
---

BREAKING: figures in Plotly's look place axis titles where Plotly does, turn crowded tick labels to
the same angle, and show the same lines by default. The axis that bars, boxes and violins stand on
has no grid, heatmaps and contours get tick marks, and giving a line or tick a color, width or length
shows it. Holochart's own templates keep their look.

In every template, annotations now widen an automatic axis so that they fit in the plot. `%{meta}`
is filled in titles, annotations, trace names, button and slider labels, and the "Click to enter …
title" texts that Plotly's chart editor leaves behind are hidden. On a category axis, a number in a
range, shape or annotation is an index, even when a category has that name. Contours that set `zmin`
and `zmax` get Plotly's colors.
