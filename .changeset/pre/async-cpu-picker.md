---
'@mk7s/holochart-render': patch
'@mk7s/holochart-traces-basic': patch
'@mk7s/holochart': patch
---

Prepare large CPU point indexes asynchronously for promise-returning 2D picks. The chart bundle
shares its basic calc worker with these pickers and uses sliced preparation where workers are
unavailable. Synchronous picks continue to answer in the same event.
