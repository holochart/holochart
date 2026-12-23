---
'@mk7s/holochart-export': patch
---

Update the MapLibre that headless tile-map export bundles from 6.11.2 to 6.23.1. MapLibre's browser
module and worker are now self-contained, so `maplibre-gl-shared.mjs` is no longer in the package.
