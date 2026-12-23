---
'@mk7s/holochart-runtime': minor
'@mk7s/holochart': minor
---

Add `streamTrace(chart, traceIndex, options)`, a writer that buffers points and appends them
once per animation frame (typed arrays for numeric columns, back-pressure while an append is
drawing), with `maxPoints` for a rolling window, `window` to slide the x axis in the same frame,
`pipe()` for async iterables, `WebSocket` and `EventSource`, and `announce` for a rate-limited
polite live region.
