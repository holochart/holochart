---
'@mk7s/holochart': minor
---

Add `@mk7s/holochart/plotly`, a `Plotly` object with plotly.js's calling conventions: functions
take an element or its id and resolve to the element, which gets Plotly's `on`, `once`,
`removeListener`, `removeAllListeners`, `data`, `layout`, `_fullData`, `_fullLayout` and
`_context`, plus `Plotly.validate`, `Plotly.Plots.resize` and `Plotly.Fx`. Code written for
plotly.js can switch with a change of import.
