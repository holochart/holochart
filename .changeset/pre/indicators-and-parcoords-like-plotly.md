---
'@mk7s/holochart-components': patch
'@mk7s/holochart-core': patch
'@mk7s/holochart-render': patch
'@mk7s/holochart-traces-basic': patch
'@mk7s/holochart-traces-finance': patch
'@mk7s/holochart-traces-stats': patch
---

- `parcoords` and `parcats` can share a color axis with `line.coloraxis`, and read numeric strings
  in `line.color` as numbers.
- `parcoords` cuts its lines and brush bars off at the ends of the axes when `range` leaves out some
  values, and spaces its ticks as Plotly does.
- The ▲ and ▼ of `indicator` deltas are in the built-in font. Before, they came from a font on a
  CDN, and the whole delta was missing without a connection.
- `indicator` numbers and titles have the size and place they have in Plotly.
- Shapes and annotations without `xref` or `yref` are placed on the paper in a figure that has no
  axes, such as one with only indicators or pies. Before, they were not drawn. One that
  names an axis the figure doesn't have goes to the first axis.
- Fewer labels are left out on a crowded y axis.
- Shapes without a `line.color` have a black outline when the template sets none, as in Plotly. It
  was dark gray.
