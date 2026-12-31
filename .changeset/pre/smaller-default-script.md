---
'@mk7s/holochart': minor
'@mk7s/holochart-traces-basic': patch
'@mk7s/holochart-export': patch
---

`holochart.iife.min.js` is 5% smaller (527 kB gzipped, from 554 kB). It now fetches three features
the first time a figure uses one, from files next to itself: menus, sliders and range controls
(`holochart-controls.iife.min.js`), marker density (`holochart-density.iife.min.js`) and animation
(`holochart-animation.iife.min.js`). If you host the script yourself, serve these files beside it.
`holochart-all.iife.min.js` still has everything in one file.
