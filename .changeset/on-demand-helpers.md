---
'@mk7s/holochart': patch
'@mk7s/holochart-components': patch
'@mk7s/holochart-render': patch
'@mk7s/holochart-traces-basic': patch
---

Smaller first downloads: the code that places pie labels, draws and drags shapes, and shapes
annotation arrows now loads with the view that uses it. `@mk7s/holochart/core` with `/pie` downloads
2.9 kB less, and the full bundle 4.5 kB less (gzipped).
