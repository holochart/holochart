---
'@mk7s/holochart-traces-3d': patch
---

Cone and bar3d primitives now compute bounds for their shader-instanced geometry and use
frustum culling for visible and GPU-pick passes. Bounds ignore hidden instances and preserve
RTC precision, cone anchors and nonuniform/reversed scales. Cone bounds refresh after data,
size/anchor or axis-scale changes; unchanged transforms reuse them. Degenerate cone axis scales
disable culling conservatively.
