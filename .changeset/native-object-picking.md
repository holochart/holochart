---
'@mk7s/holochart-render': patch
---

GPU picking accepts native Three `Points`, `Line`, `LineSegments` and `LineLoop` objects.
Proxies share geometry and preserve native topology, point size/attenuation, line width and
depth state. Points default to vertex IDs; lines default to object IDs and can report each
segment's provoking endpoint in vertex mode.

Generic occluders clear a previously drawn pick ID when they win the depth test, so an
occluder drawn after a pickable hides it correctly.
