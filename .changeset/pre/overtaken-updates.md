---
'@mk7s/holochart-runtime': patch
'@mk7s/holochart-render': patch
'@mk7s/holochart': patch
---

Fix updates that overtake a chart still calculating or loading:

- The overtaken updates' events (`restyle`, `relayout`, `react`, …) are emitted with the draw that
  replaces them, and an overtaken `config` change is applied. Both were lost.
- When strict mode rejects the newer update, the chart returns to the last figure it accepted and
  draws it, instead of keeping an undrawn one.
- `react()` with an unchanged figure waits for a draw in progress, and draws again after a failed one.
- `destroy()` settles updates queued behind the pass it interrupts.

Also: `streamTrace` stops its sources and drops its buffer when the chart is destroyed, ignores a
message that arrives after `stop()`, and sends points buffered behind a failed append. A worker
message that cannot be read moves the work to the main thread instead of leaving it pending. The
animation and `addObject` code can be downloaded again after a failed attempt. A chart or export
that finds the WebGL context budget spent draws through a live shared renderer even when its
`antialias` or `powerPreference` differs.
