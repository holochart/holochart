---
'@mk7s/holochart-render': patch
---

Clip directional and point-light shadow passes to the same axis box as visible meshes.
Retire owned shadow materials when clipping or casting is disabled and on mesh disposal,
while preserving caller-supplied shadow materials.
