---
'@mk7s/holochart-core': patch
'@mk7s/holochart': patch
---

Every bundle is about 2 kB (gzip) smaller: colors are read by a small parser of our own, with the
same results, instead of by d3-color.
