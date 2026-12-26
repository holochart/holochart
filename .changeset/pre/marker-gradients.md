---
'@mk7s/holochart-render': minor
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-components': minor
'@mk7s/holochart-traces-basic': minor
'@mk7s/holochart-traces-geo': minor
'@mk7s/holochart': minor
---

Markers of `scatter`, `scatterpolar`, `scatterternary` and `scattergeo` can be filled with a gradient:
`marker.gradient.type` (`'radial'`, `'horizontal'` or `'vertical'`) and `marker.gradient.color`, for a
trace or per point. The legend and the SVG export draw it too, and the code loads only for figures
that use it.
