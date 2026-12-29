---
'@mk7s/holochart': minor
---

`validate` no longer reports hover and drag settings such as `layout.hoverlabel`, `clickmode` or
`hoverdistance` as unknown when the page has not made a chart yet. `@mk7s/holochart/validate` now
exports `repairFigure`, which applies the fixes that validation issues carry.
