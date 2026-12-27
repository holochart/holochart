---
'@mk7s/holochart-core': minor
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-render': minor
'@mk7s/holochart-components': minor
'@mk7s/holochart-traces-basic': minor
'@mk7s/holochart-traces-stats': minor
'@mk7s/holochart-traces-sci': minor
'@mk7s/holochart-traces-finance': minor
'@mk7s/holochart': minor
---

BREAKING: a horizontal legend that doesn't fit in one row lines its items up in columns of equal
width, as in Plotly. Legend groups keep their order with `traceorder: 'reversed'`, which only turns
the items around, and box and lasso selection picks a bar when the end of the bar is inside, not its
middle.

Contours and colorbars also look as in Plotly: a colorbar shows the contour levels as steps or
lines, a legend shows the colorscale of a heatmap or contour, and heatmap cells of unequal sizes are
smoothed from their own centers. Dates may be written short (`'2024-1-5'`), `textposition` takes one
word (`'top'`), an area filled `tonext` leaves out the holes of the trace inside it, and polar bars
are drawn on log and date radial axes. Axes with range breaks choose their tick step from the data
that is shown, and 2D histograms on them are drawn again.
