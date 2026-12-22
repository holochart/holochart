---
'@mk7s/holochart-traces-basic': patch
'@mk7s/holochart-render': patch
'@mk7s/holochart': patch
---

Fix hovering and clicking a density pixel (`marker.aggregate`) with a mouse: whole-pixel pointer
positions, which is what a mouse reports, picked the pixel above the one under the pointer. Fix
picking the edge of a native `Points` object in Firefox on Linux, which only answered at the
point's center. A table loads its drawing code once in WebKit, not twice.
