---
'@mk7s/holochart-traces-map': patch
'@mk7s/holochart': patch
'@mk7s/holochart-export': patch
'@mk7s/holochart-runtime': patch
---

Add `marker.aggregate` to scatter maps. Crowded views can draw GPU density and switch back to
individual markers as the camera moves. Very large inputs use paged GPU buffers.
