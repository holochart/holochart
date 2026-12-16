---
'@mk7s/holochart': patch
'@mk7s/holochart-components': patch
'@mk7s/holochart-export': patch
---

Load the colorbar view on demand in ESM and classic-script charts. The first chart showing a
colorbar waits for its drawing code, and offline export keeps the view available locally.
