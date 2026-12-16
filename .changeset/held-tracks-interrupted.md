---
'@mk7s/holochart-runtime': patch
---

Fix frame sequences whose frames move both an axis range and the traces: with the default
`ordering: 'layout first'` the traces stayed at the first frame until the last, because each frame
interrupted the previous transition and started its held values from the stale drawn state. A
transition that interrupts another now starts held values where the interrupted one jumped them.
