---
'@mk7s/holochart': patch
'@mk7s/holochart-traces-basic': patch
'@mk7s/holochart-traces-stats': patch
'@mk7s/holochart-traces-sci': patch
'@mk7s/holochart-traces-finance': patch
'@mk7s/holochart-traces-hier': patch
'@mk7s/holochart-traces-3d': patch
'@mk7s/holochart-traces-graph': patch
---

The trace packages ship a file per chart type, so an app downloads less. With
`@mk7s/holochart/auto`, a bar chart no longer brings scatter and pie, and a heatmap page went from
303 to 192 kB gzipped. `@mk7s/holochart/core` with `@mk7s/holochart/heatmap` went from 203 to 162 kB.
