---
'@mk7s/holochart-traces-graph': patch
---

Keep graph links interactive while a layout moves. Worker-enabled graphs can query a nearby
frame's hover grid and check hits against the current paths. Larger moves use a direct scan
while the worker prepares a fresh grid.
