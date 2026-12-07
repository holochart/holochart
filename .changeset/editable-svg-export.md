---
'@mk7s/holochart': minor
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-render': minor
'@mk7s/holochart-core': minor
'@mk7s/holochart-components': minor
---

Add SVG export to `toImage`, `downloadImage`, and the modebar camera. Standard 2D
marks and text remain editable, with labeled image layers for raster-only content.
Self-hosted classic-script installs should serve `holochart-svg-export.js` beside
the main script. SVG still uses WebGL to settle the chart and draw raster layers.
