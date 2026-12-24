---
'@mk7s/holochart-core': minor
'@mk7s/holochart-components': minor
---

Use `ticklabelindex` to place labels at minor ticks on linear and date axes. Pass an array
of offsets to label several ticks per major tick, including offset zero for the major tick.
`ticklabelindex` takes no style function: the schema DSL's number attributes have a new
`perPoint: false` option for arrays that are not one value per point.
