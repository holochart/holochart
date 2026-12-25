---
'@mk7s/holochart-traces-stats': minor
---

BREAKING: the x and y axis of a `splom` dimension are linked by default, as in Plotly: they share
one range, and zooming a column also zooms its row. Set the dimension's `axis.matches: false` to
keep them apart.
