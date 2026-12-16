---
'@mk7s/holochart-traces-basic': minor
'@mk7s/holochart-core': minor
'@mk7s/holochart': minor
---

Add `marker.aggregate` to `scatter`: `'density'` draws the trace as the number of points under
each pixel, binned on the GPU and coloured on a log scale (from `marker.colorscale`, else a ramp
of the marker colour); `'auto'` switches between density and markers as zooming changes the
points per pixel (`marker.aggregatethreshold`, default 1). The density code loads on first use.
Hover over a trace of a million points or more no longer blocks on its first query: the hover
index is built in the scatter worker whatever `config.worker` says (in main-thread slices where
no worker can be created), and hover answers once it is ready.
