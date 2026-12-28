---
'@mk7s/holochart': minor
'@mk7s/holochart-traces-map': minor
---

`scattermap` accepts Plotly's `cluster`: markers that are close to each other are drawn as one
circle with their count, and come apart as the map zooms in. `size`, `color` and `opacity` can
change with the number of points through `step`. Pages that host the script-tag files themselves
also need `holochart-map-clusters.js`.
