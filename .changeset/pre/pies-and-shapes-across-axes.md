---
'@mk7s/holochart-core': minor
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-components': minor
'@mk7s/holochart-traces-basic': minor
'@mk7s/holochart': minor
---

The last flat charts that differed from Plotly:

- Pies take `automargin`, which grows the margins until the labels outside the pie fit, and lists for
  `showlegend`, `legend` and `legendrank`, with one entry per slice.
- `shapes[].xref` and `yref` take a list, so that a shape can reach from one axis to another. New are
  `x0shift`, `x1shift`, `y0shift`, `y1shift`, `legendgrouptitle` and `legendwidth`.
- A bar's error bar that ends at zero no longer lifts the bars off the axis.
- In Plotly's look, legend entries fade with the `opacity` of their trace or shape, and shapes have
  Plotly's square swatch.
- `<span style="fill: …">` colors text, like `color`.
- A trace module can push the margins with the new `pushMargin` hook, and a `LegendItem` can name its
  `legend` and `rank`.
- The default script fetches the text editing controls (`holochart-editing.iife.min.js`) with the
  first `editable` chart. If you host the script yourself, serve this file beside it.
