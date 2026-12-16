---
'@mk7s/holochart': minor
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-core': minor
'@mk7s/holochart-components': minor
---

Add single-page PDF export via `toImage`, `downloadImage`, and the modebar camera.
PDF reuses the SVG drawing, embedding fonts and preserving the existing raster layers.
Page dimensions use 96 CSS pixels per inch and `scale` controls raster resolution only.
Classic-script deployments should serve `holochart-pdf-export.js` beside the main script
and the SVG companion.
