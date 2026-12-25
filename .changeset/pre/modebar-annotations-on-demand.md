---
'@mk7s/holochart-components': minor
'@mk7s/holochart': minor
---

Load the modebar toolbar and annotation drawing on demand in the ESM packages, which takes about
10 kB gzipped off the full bundle's first download. A figure's annotations are drawn by `chart.ready`
as before. The toolbar that shows on hover (the default) is now added right after the first frame,
and `chart.ready` doesn't wait for it; with `displayModeBar: true` it does. The script-tag builds
still contain both. `@mk7s/holochart-components` no longer exports the `@internal` modebar and
annotation-geometry helpers.
