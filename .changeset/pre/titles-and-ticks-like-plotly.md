---
'@mk7s/holochart-core': minor
'@mk7s/holochart-components': minor
'@mk7s/holochart-themes': minor
'@mk7s/holochart-traces-stats': minor
'@mk7s/holochart-traces-sci': minor
'@mk7s/holochart-traces-finance': minor
'@mk7s/holochart': minor
---

BREAKING: `contourLevelText` is no longer exported from `@mk7s/holochart-traces-stats`, and a contour
value exactly on a level counts as below it, as in Plotly. In Plotly's look (`template:
'plotly-classic'` or `'none'`) an axis with `overlaying` puts its ticks where the other axis has its
own: set `tickmode: 'auto'` for separate ones.

More of Plotly's look is drawn as Plotly draws it: titles and subtitles, titles of horizontal
colorbars, slanted tick labels, mirrored ticks, the room beside legends and colorbars, sliders and
update menus, the separators of multicategory axes, and the grid on colored backgrounds, whose
color is now mixed from the axis' color and `plot_bgcolor`. Labels on contour lines take the number
format of the colorbar, shapes and images `above` the traces cover pies too, and
`exponentformat: 'SI extended'` adds the prefixes from quecto to quetta.
