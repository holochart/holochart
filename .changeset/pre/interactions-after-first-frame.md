---
'@mk7s/holochart-runtime': minor
'@mk7s/holochart': minor
---

Charts load the code for hover, clicks, zoom, pan and selection once they are drawn, so the first
download is about 16 kB smaller (gzipped). `chart.ready` doesn't wait for it. Pointer events and
`chart.hover()` calls that come earlier are kept and handled in order when it arrives; `chart.hover()`
right after `chart.ready` can therefore show its label a moment later.
