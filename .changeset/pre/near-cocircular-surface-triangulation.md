---
'@mk7s/holochart-traces-3d': patch
---

Keep `scatter3d` surface triangulation Delaunay when points are nearly co-circular. The
triangulator evaluates ambiguous edge flips exactly instead of using an unreliable rounded sign.
