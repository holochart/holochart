---
'@mk7s/holochart-core': minor
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-components': minor
'@mk7s/holochart-traces-basic': minor
'@mk7s/holochart-traces-stats': minor
'@mk7s/holochart-traces-sci': minor
'@mk7s/holochart-traces-finance': minor
'@mk7s/holochart-traces-hier': minor
'@mk7s/holochart-traces-geo': minor
'@mk7s/holochart-traces-graph': minor
'@mk7s/holochart-traces-3d': minor
'@mk7s/holochart': minor
---

`hovertemplatefallback` and `texttemplatefallback` set the text shown for a template variable that
has no value, on every chart type and on shape labels; `false` keeps the variable as written. As in
Plotly, the default is `-`: text labels left a gap before, and the hover labels of Sankey, chord
and network links and nodes showed the variable's name. The runtime's `formatTemplate` has the same
default.

Colorbars take `tickformatstops` and `labelalias`.
