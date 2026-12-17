---
'@mk7s/holochart-render': patch
---

Text that cannot be typeset no longer leaves an unhandled rejection: outside a page or a worker
(Node, where the text engine has no `self`) labels stay untypeset, and when the engine throws,
`ready` settles at once instead of after the typesetting time limit. Either way the page gets one
warning.
