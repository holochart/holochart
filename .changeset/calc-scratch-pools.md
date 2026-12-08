---
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-traces-stats': patch
'@mk7s/holochart-traces-3d': patch
---

Add an experimental pooled calc handler with request-scoped typed-array scratch, a bounded
cache, and disposal accounting. Histogram/contour and iso/streamtube workers and sliced
fallbacks reuse temporary buffers while preserving independently owned results and caller
inputs. Worker-host disposal now retires fallback caches before a later request creates a new
handler. The base transport remains available without the pool implementation.
