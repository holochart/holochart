---
'@mk7s/holochart-traces-map': patch
'@mk7s/holochart': patch
---

TypeScript projects that don't install the optional `maplibre-gl` peer type-check again: the
shipped declarations no longer import `maplibre-gl` (or any other package) for side effects only.
