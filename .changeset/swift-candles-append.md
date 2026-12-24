---
'@mk7s/holochart-render': patch
'@mk7s/holochart-traces-finance': patch
---

Appending to large candlestick and OHLC charts builds and uploads only the new bars. The wicks and price lines were rebuilt on every `extendTraces` before, which took most of the time at 100,000 bars. The new `appendPolylines` from `@mk7s/holochart-render/line-append` does the same for any `LinePrimitive` made of separate polylines.
