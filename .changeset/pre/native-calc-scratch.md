---
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-traces-stats': patch
'@mk7s/holochart-traces-3d': patch
---

Provide an experimental chart-owned native scratch scope that loads its bounded pool on first
use and retires it on teardown. Native histogram/contour and iso/streamtube calculations reuse
temporary arrays while keeping results independently owned. Histogram module calc loads its
math on demand; the pure math helpers remain synchronous and chart readiness awaits calc.
