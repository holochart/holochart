---
'@mk7s/holochart': minor
---

BREAKING: `Plotly.validate` of `@mk7s/holochart/plotly` needs `await Plotly.preload()` before it, and
throws while code it needs is not loaded.

`@mk7s/holochart/auto` loads the chart types a figure uses, so an app can draw any figure without
downloading them all: a first scatter chart downloads 193 kB gzipped without three.js, where the full
bundle downloads 503 kB. `preload(['heatmap'])` fetches a type ahead. `@mk7s/holochart/plotly` and
`<holo-chart>` (`@mk7s/holochart/element`) now go through it instead of the full bundle. If your
code uses other things they registered, such as every trace type for `@mk7s/holochart/core`, import
`@mk7s/holochart` too. Tile maps still need `@mk7s/holochart/map`.
