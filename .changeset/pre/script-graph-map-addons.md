---
'@mk7s/holochart': minor
'@mk7s/holochart-runtime': patch
---

Network graphs and tile maps work from a script tag. `holochart.iife.min.js` loads
`holochart-graph.iife.min.js` for `graph`, `chord` and `decisiontree`, `holochart-graph3d.iife.min.js`
for `graph3d` (after `holochart-3d.iife.min.js`) and `holochart-map.iife.min.js` for the tile-map
traces when a figure needs them, or early with `Holochart.preload(['graph'])`. MapLibre, its worker
and its stylesheet ship in `dist/maplibre/`, so self-hosted copies need the whole `dist` directory.

Image exports from the script-tag build draw painters marked `underlay` behind the figure, as the
ES modules do.
