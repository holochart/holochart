---
'@mk7s/holochart-core': patch
---

Ticks of an axis zoomed in further than floating point can resolve (for example a log axis a
trillionth of a decade wide) stay in order: the sequence stops where a step no longer moves past
the previous tick, instead of wobbling back.
