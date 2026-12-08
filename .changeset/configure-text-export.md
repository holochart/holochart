---
'@mk7s/holochart-render': patch
'@mk7s/holochart': patch
---

Export `configureText` and its `TextConfig` type from `@mk7s/holochart` (and `Holochart.configureText` in the script-tag build), and mark them stable. Under a Content Security Policy whose `script-src` does not allow `blob:`, call `configureText({ useWorker: false })` before the first chart so text is typeset on the main thread; it used to be reachable only as the experimental `render.configureText`. The warning logged when text is not typeset now names that call.
