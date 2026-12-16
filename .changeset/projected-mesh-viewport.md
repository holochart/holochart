---
'@mk7s/holochart-runtime': patch
'@mk7s/holochart-traces-geo': patch
---

Keep the visible pieces of data-sized geographic meshes that cross both the map seam and the viewport edge. Drawing and export clip the projected geometry at the viewport, and picks still refer to the source face.
