---
'@mk7s/holochart-traces-basic': minor
'@mk7s/holochart-core': patch
'@mk7s/holochart': minor
---

New `quiver` trace: arrows for a vector field, with Plotly's attributes. Each arrow starts at `x`, `y`
and follows `u`, `v`. `lengthmode`, `lengthfactor`, `arrowref` and `anchor` set how vectors are drawn,
and a colorscale on `marker` colors arrows by the length of their vector or by `marker.color`.
