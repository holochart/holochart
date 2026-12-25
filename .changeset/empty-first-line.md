---
'@mk7s/holochart-render': patch
'@mk7s/holochart': patch
---

Two text and marker fixes: text that starts with `<br>` or a line break (an axis title pushed down a
line, as Plotly figures do) is drawn without fetching a fallback font from a CDN, so it no longer
disappears offline, and a `null` in a `marker.symbol` array draws the default circle instead of
failing the trace.
