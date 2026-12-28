---
'@mk7s/holochart-core': minor
'@mk7s/holochart-render': patch
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-components': minor
'@mk7s/holochart-traces-basic': minor
'@mk7s/holochart-traces-stats': minor
'@mk7s/holochart-traces-sci': minor
'@mk7s/holochart': minor
---

More charts look the way Plotly draws them:

- Automatic ticks sit under grouped bars and boxes instead of between them.
- Table rows grow only for text that wraps or has line breaks or markup, not for every space.
- A polar or ternary subplot is drawn even when its traces have no data.
- Bars without a height show their outline, and `marker.line.width` lists may hold numbers as text.
- An arrow annotation whose point is outside the range is shown when its tail is inside on the same
  axis, the arrow of a turned label starts at the label's edge, and annotations and shapes at an
  unknown category go to the middle of the axis.
- A box or violin takes a grouped category as one string (`x0: '2017,day 2'`), and is not drawn at a
  category that doesn't exist.
- Contours with set levels and `coloring: 'heatmap'` extend the range of their color axis.
- In Plotly's look, selections have a faint band around their outline, bars are never thinner than a
  pixel, and `parcoords` lines are thinner. Uncolored `parcoords` and `parcats` traces all take the
  first color of the colorway.

Colors can be written with spaces, as in `rgb(255 165 0 / 50%)` and `hsl(180deg 60% 40%)`, and one
enormous value (1e100) no longer makes the rest of a line disappear.
