---
'@mk7s/holochart-core': minor
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-components': minor
'@mk7s/holochart-traces-basic': minor
'@mk7s/holochart-traces-stats': minor
'@mk7s/holochart-traces-finance': minor
'@mk7s/holochart-traces-sci': minor
'@mk7s/holochart': minor
---

BREAKING: bars are laid out as in Plotly. A trace with a `base` stays out of the stacks, a trace with
an `offset` out of the groups, overlaid traces each keep their own bar width, and bars without a value
keep their place on the axis. Offset groups line up across matching axes and across bars, boxes,
violins, funnels and waterfalls. Matching category axes share one list of categories.

In Plotly's look, `opacity` no longer fades an area filled to an axis or another trace, the legend
lists stacked bars and filled areas from the top down and shows the line and marker of an area, and
an axis that no trace, annotation, shape or image is on is hidden. `barpolar` applies its `opacity`, and a violin's `span` takes
`null` for an end.
