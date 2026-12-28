---
'@mk7s/holochart-traces-sci': minor
'@mk7s/holochart-themes': patch
'@mk7s/holochart-core': patch
'@mk7s/holochart-export': patch
'@mk7s/holochart': minor
---

New `carpet` trace: a grid over two parameters `a` and `b`, drawn where it lies in x and y, with
Plotly's attributes. Without `x` it draws a cheater plot, slanted by `cheaterslope`. Dates and category
names work as parameters. The script-tag build loads it from `holochart-carpet.iife.min.js`.
