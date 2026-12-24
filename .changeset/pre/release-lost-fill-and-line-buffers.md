---
'@mk7s/holochart-render': patch
---

Release the GPU handles owned by line and fill geometry when WebGL is lost, before the renderer
restores its buffer cache. This prevents stale WebGL buffer deletion errors when a map is dragged
after context restoration in WebKit.
