---
'@mk7s/holochart-render': minor
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-components': minor
'@mk7s/holochart-traces-basic': minor
'@mk7s/holochart-traces-geo': patch
'@mk7s/holochart-traces-graph': patch
'@mk7s/holochart': minor
---

`scatter` draws arrows along a line: `marker.angleref: 'previous'` turns each marker away from the
point before it, `marker.standoff` moves it back from its point, and `line.backoff` ends the line
before it. By default a line now ends at the back of `arrow` symbols, as in Plotly.

The `arrow` and `arrow-wide` symbols have the shape and size of Plotly's (they were wider); the
arrowheads of directed `graph` links use the same symbol. The legend shows a marker at its
`marker.angle`.
