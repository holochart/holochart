---
'@mk7s/holochart': minor
'@mk7s/holochart-render': minor
'@mk7s/holochart-runtime': minor
---

Draw plain Latin labels with a small built-in font (11 kB), so a chart no longer downloads the full regular face (52 kB compressed for the script-tag build) before its first label. Bold, italic and text with other characters load their font on demand: a chart on screen draws first and redraws when the font arrives, so `chart.ready` no longer waits for those faces. Image export still does.

The built-in font needs no `blob:` or `data:` source in `font-src` or `connect-src` of a Content Security Policy any more, and the script-tag build fetches each font file once.

A label whose font cannot be loaded no longer keeps the other labels of its trace from being drawn.
