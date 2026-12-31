---
'@mk7s/holochart-core': minor
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-components': minor
'@mk7s/holochart-themes': minor
'@mk7s/holochart-traces-sci': minor
'@mk7s/holochart': minor
---

BREAKING: Automatic margins follow Plotly's rules where `margin.gutter` is unset, as in
`template: 'plotly-classic'`, `'none'` and the other Plotly templates. Legends, colorbars and axes
get up to 12 px of room outside them (`margin.gutter: 0` turns that off), axes also make room for
tick labels that reach past their ends and for mirrored lines, and legend titles are 1.2 times as
large as the legend. The default look sets `margin.gutter: 4` and keeps its margins;
the high-contrast and neon themes now set it too.

In every look:

- The title of an axis with a range slider is below the slider.
- Hiding, showing, moving or resizing a trace's colorbar with `restyle` now updates the margins.
- A vertical legend or colorbar with `xref: 'container'`, or a horizontal one with
  `yref: 'container'`, gets a margin of its own, and such a legend starts at the right or bottom
  edge.
- `title.automargin` with `yref: 'paper'` puts the title right above the plot area, or below it with
  `y: 0`, and makes room for it there.
- A single trace with `showlegend: true` shows the legend.
- A line break in a trace's name is a space in the legend.
- Components can return `pad` in a margin push: the room to keep outside it.
