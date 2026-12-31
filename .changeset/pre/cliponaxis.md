---
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-traces-basic': minor
'@mk7s/holochart-traces-stats': minor
'@mk7s/holochart-traces-finance': minor
'@mk7s/holochart': minor
---

`cliponaxis: false` draws the markers and labels of `scatter`, and the labels of `bar`, `histogram`,
`funnel` and `waterfall`, whole at the edge of the plot. Points outside the axis ranges are hidden.
Trace modules can add primitives to `TracePlotContext.unclipped` for the same effect.
