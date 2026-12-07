---
'@mk7s/holochart-traces-3d': patch
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-traces-finance': patch
'@mk7s/holochart-traces-hier': patch
'@mk7s/holochart-traces-stats': patch
---

Scatter3d clips markers, spheres, lines, tubes, ribbons, text, error bars, projections and
surface fills to fixed scene axis ranges. GPU picks use the same bounds, including cropped
pick cameras and sphere hit depth. Range changes refresh the bounds without rebuilding calcdata.

Scatter3d drawing loads on first use. The experimental `@mk7s/holochart-runtime/view` entry
provides `createLazyTraceRenderer` and `LazyTraceRenderer`; stats, hierarchy and finance drawing
now share this readiness adapter. It holds chart readiness until drawing attaches, retries
failed loads on a later update, and ignores results arriving after disposal.
