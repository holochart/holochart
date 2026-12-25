---
'@mk7s/holochart-render': patch
'@mk7s/holochart-traces-basic': patch
'@mk7s/holochart-traces-geo': patch
---

Fix three drawing errors: a 3D chart could show its old data for one frame after an update that followed a hover, point density disappeared after a lost WebGL context was restored, and `marker.angleref: 'previous'` hid globe markers whose previous point was on the far side.
