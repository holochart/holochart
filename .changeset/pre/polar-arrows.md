---
'@mk7s/holochart-traces-basic': patch
'@mk7s/holochart-traces-sci': minor
'@mk7s/holochart': minor
---

`scatterpolar` and `scatterternary` draw arrows along their lines: `marker.angleref: 'previous'`,
`marker.standoff` and `line.backoff`. An arrow that comes from a point outside the plot is drawn,
also on `scatter` with `cliponaxis: false`.
