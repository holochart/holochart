---
'@mk7s/holochart': minor
'@mk7s/holochart-core': minor
'@mk7s/holochart-traces-map': minor
---

Tile maps accept the remaining Plotly attributes except clusters. `scattermap` adds
`marker.angle`, `marker.sizemode`, `sizeref` and `sizemin`, and `texttemplate`. `choroplethmap` adds
`marker.line`, `text`, `hoverinfo`, `zmid`, `zauto` and `autocolorscale`. `densitymap` adds `zmin`,
`zmid`, `zauto` and `autocolorscale`. A map without a `center` or `zoom` now fits its points
(`layout.map.fitbounds`), choropleth regions have Plotly's thin outline, and a trace without a
`colorscale` uses the template's scale instead of Viridis. Hover labels show coordinates as
`(lat°, lon°)`. `uirevision` on `layout.map` and other subplots keeps their view on its own.
Pages that host the script-tag files themselves also need `holochart-map-layers.js` for
`layout.map.layers`.
