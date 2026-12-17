---
'@mk7s/holochart-render': patch
---

When the text engine throws while typesetting, `ready` now settles at once and the page gets one
warning, instead of waiting for the typesetting time limit and leaving an unhandled rejection.
