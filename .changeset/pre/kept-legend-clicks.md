---
'@mk7s/holochart-components': patch
'@mk7s/holochart-core': patch
'@mk7s/holochart-runtime': minor
'@mk7s/holochart': patch
---

`react` with an unchanged `uirevision` keeps the traces hidden or shown from the legend, the choices
made in the modebar (drag and hover modes, zoom, reset, spike lines), and names and colorbars edited
on the chart, as Plotly does. If the app changes such an attribute afterwards with `restyle` or
`relayout`, `react` keeps the app's value. `chart.updateAttributes` takes `{ gui: true }` like
`restyle` and `relayout`.

A legend or arrowless annotation with automatic anchors lands where it is dropped, instead of
jumping when it crosses a third of the plot. The edit controls, legend buttons and legend scrolling
download again on the next draw after a failed download, and `chart.ready` waits for the rest of the
text when one download fails.
