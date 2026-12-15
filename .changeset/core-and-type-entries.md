---
'@mk7s/holochart': minor
---

Import only the traces you draw: `@mk7s/holochart/core` is the chart API with the components,
themes and colors registered and no trace, and `@mk7s/holochart/<type>` registers one trace type
(`scatter`, `bar`, `heatmap`, … for every type of the full bundle), the same module the full
bundle registers. `@mk7s/holochart/all` is the full bundle.

```ts
import { createChart } from '@mk7s/holochart/core';
import '@mk7s/holochart/scatter';
```

`CoreFigure` (the figure type of `/core`'s `createChart`, `react`, …) takes the trace types whose
entries the program imports, and every built-in trace while it imports none. The family entries
(`/geo`, `/map`, `/graph`, `/decisiontree`, `/distributions`) add their types the same way.

The type entries are generated from the full bundle's trace registry, with the `exports` entries
of `package.json`.
