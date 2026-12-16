---
'@mk7s/holochart-traces-basic': minor
---

Scatter: two more `marker.aggregate` modes, both on the GPU and re-computed as you zoom and pan.
`'hexbin'` counts points into hexagons of `marker.aggregatesize` px radius; `'kde'` draws a 2D
kernel density estimate with a Gaussian of `marker.aggregatesize` px. Colours, hover and selection
work as with `'density'`.
