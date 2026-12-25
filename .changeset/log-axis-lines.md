---
'@mk7s/holochart-traces-basic': patch
'@mk7s/holochart': patch
---

On a log axis, `scatter` lines and fills now run off the low end of the axis toward a value of zero
or less, as in Plotly, also in stacked areas. Before, the line had a gap there and a fill joined the
points on either side. Missing values are still gaps.
