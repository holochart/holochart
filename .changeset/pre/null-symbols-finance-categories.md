---
'@mk7s/holochart-render': patch
'@mk7s/holochart-traces-basic': patch
'@mk7s/holochart-traces-finance': patch
---

`candlestick` and `ohlc` draw on a multicategory x axis (`x: [groups, items]`), and an empty entry in
a `marker.symbol` array draws a circle. Both used to stop the chart from drawing.
Hover labels and events of `scatter`, `bar`, `candlestick` and `ohlc` give a multicategory position as
its group and item, where they had a whole row or nothing.
