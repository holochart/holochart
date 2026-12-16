---
'@mk7s/holochart-traces-graph': minor
'@mk7s/holochart': minor
---

Use the layout worker automatically for large 2D graphs. Set `worker: false` on the trace or
`config.worker: false` on the figure to keep layout on the main thread. Small graphs and other
traces retain their previous default behavior.
