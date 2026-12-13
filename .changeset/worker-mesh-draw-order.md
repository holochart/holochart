---
'@mk7s/holochart-render': patch
---

Skip the GPU index upload when a worker-prepared mesh already has its triangle vertices in draw order. Translucent meshes create an index when depth sorting needs one.
