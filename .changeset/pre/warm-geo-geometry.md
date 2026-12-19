---
'@mk7s/holochart-render': patch
---

Release GPU buffers for registered chart primitives during WebGL context loss so destroying a chart after restore no longer tries to delete buffers from the old context.
