---
'@mk7s/holochart-render': patch
---

A line that received several `extendTraces` updates while its chart was scrolled out of view is drawn whole when the chart returns. Only the last update reached the GPU before.
