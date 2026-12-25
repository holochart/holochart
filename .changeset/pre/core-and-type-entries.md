---
'@mk7s/holochart': minor
---

Import only the chart types you use: `@mk7s/holochart/core` has the chart functions, axes, titles and
modebar without any trace, and `@mk7s/holochart/<type>` (`/scatter`, `/bar`, `/pie`, one per built-in
type) registers a type for it. The core's other components, the themes and the named color scales
load when a figure uses them; `preload` fetches them ahead. `/core` with `/scatter` downloads 175 kB
gzipped without three.js, where the full bundle downloads 503 kB. The figure types of `/core` narrow
to the types imported. `validate` and `plotSchema` for the core are in `@mk7s/holochart/validate`.
`@mk7s/holochart/all` is another name for the full bundle.
