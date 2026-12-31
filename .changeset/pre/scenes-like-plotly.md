---
'@mk7s/holochart-traces-3d': minor
'@mk7s/holochart-traces-basic': patch
'@mk7s/holochart': minor
---

BREAKING: 3D charts have Plotly's proportions. `scatter3d` markers with one `marker.size` are 75% wider
(size 8 draws a 14 px circle) and markers sized per point 12% narrower; 3D lines, error bars and
surface contour lines are drawn at half their `width`; axes get up to 9 ticks and fainter grid
lines; `aspectmode` `data` and `auto` no longer count error bars and cone sizes. The `x`, `y` and
`z` of `scene.annotations` are exponents on log axes, like `range`, and autorange makes room for
the annotations.

`scatter3d`: markers and labels at the edge of a scene are no longer cut, labels keep one font size
away from their point, `textfont.weight`, `style` and `variant` take one value per point, and
markers take the line's colors per point by default.

A `colorbar` object on a marker or line shows the colorbar without `showscale: true`, as in Plotly.
