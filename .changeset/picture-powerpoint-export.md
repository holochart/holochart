---
'@mk7s/holochart': minor
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-export': minor
'@mk7s/holochart-components': minor
---

Export one or several charts as a PowerPoint deck with `format: 'pptx'`. Each slide has an
editable title, an SVG chart with a PNG fallback, and accessible text in the picture and
speaker notes. Optional share links are recorded in notes without publishing the charts.
Published short links also make their chart pictures clickable.
Use **Download PowerPoint** in Share to export a single slide with the selected presentation preset.
Use `holochart refresh` or the Node `refreshDeck` API to update linked pictures in a copy of an
existing deck. A revision map replaces immutable publication links with newly published versions.
Refresh keeps the original slide layout and projection settings. It can restore the SVG when an
editor keeps only the PNG and the picture link.
