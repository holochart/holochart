---
'@mk7s/holochart-runtime': patch
---

A quick click on a point no longer swallows its hover: when the press came before the frame that would have shown the hover label, the label and the `hover` event were lost until the pointer moved again.
