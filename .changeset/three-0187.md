---
'@mk7s/holochart-components': patch
'@mk7s/holochart-express': patch
'@mk7s/holochart': patch
'@mk7s/holochart-render': patch
'@mk7s/holochart-runtime': patch
'@mk7s/holochart-traces-3d': patch
'@mk7s/holochart-traces-basic': patch
'@mk7s/holochart-traces-finance': patch
'@mk7s/holochart-traces-geo': patch
'@mk7s/holochart-traces-graph': patch
'@mk7s/holochart-traces-hier': patch
'@mk7s/holochart-traces-map': patch
'@mk7s/holochart-traces-sci': patch
'@mk7s/holochart-traces-stats': patch
---

Support three.js 0.187: the `three` peer range (and `@types/three`'s, where declared) is now
`>=0.180.0 <0.188.0`, tested with 0.187.0. The classic 3D add-on keeps sharing the main script's
three.js with 0.187.

With three 0.187, charts sharing one renderer no longer keep a removed 3D scene's shadow map alive:
three now frees a render target's depth texture without a `dispose` event, and Holochart's
shared-texture bookkeeping held on to it.
