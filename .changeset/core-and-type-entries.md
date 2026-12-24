---
'@mk7s/holochart': minor
---

Import only the chart types you use: `@mk7s/holochart/core` has the chart functions, components,
themes and colorscales without any trace, and `@mk7s/holochart/<type>` (`/scatter`, `/bar`, `/pie`,
one per built-in type) registers a type for it. `/core` with `/scatter` downloads 236 kB gzipped
without three.js, where the full bundle downloads 525 kB. The figure types of `/core` narrow to the
types imported. `@mk7s/holochart/all` is another name for the full bundle.
