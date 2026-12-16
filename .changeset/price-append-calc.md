---
'@mk7s/holochart-traces-finance': minor
'@mk7s/holochart': patch
---

Candlestick and OHLC end appends convert only added price rows and reuse spare calc buffers.
Direction follows the previous drawn close; spacing remains exact. Prepend, trimming, periods,
category/multicategory axes and unaligned arrays fall back to full calc. Geometry and cross-trace
layout remain on the existing full update paths.

Ordinary finance `calc()` remains synchronous. The first `calcAppend()` call may return a
promise while its optional math loads; subsequent calls run synchronously. Cancelled work
does not mutate price buffers. Classic-script deployments must serve the shipped
`holochart-finance-stream.js` beside the main script. Companion URL resolution now shares
the font loader's captured script URL with the 2D worker bridges.

Unpadded price ranges now accumulate from appended rows and are reused by autorange. Slot
padding still follows current cross-trace spacing, and missing bars' valid prices still count
toward the range. First append scans the previous calc; later appends scan only their tail.
