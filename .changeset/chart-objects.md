---
'@mk7s/holochart-render': minor
'@mk7s/holochart-traces-3d': minor
'@mk7s/holochart-runtime': minor
'@mk7s/holochart': minor
---

New `chart.addObject(object, { subplot, scale })` puts your own three.js objects in a chart's
data space. They follow zoom, pan, relayout and resizes, and in a 3D scene its aspect ratio
and camera. They are drawn in image exports. Objects can live on:

- a cartesian subplot (`'xy'`);
- a 3D scene (`'scene'`);
- the whole chart (`'paper'`, in CSS px).

With `scale: 'data'` (the default), the object's units are data units. With `scale: 'pixels'`,
only its position is: its size stays in CSS px, or in scene units in 3D.

The new `chart.objectsAt(x, y)` picks the objects under a point and returns the hit in data
coordinates. Objects stay the caller's: removing them or destroying the chart never disposes them.

`Viewport` has a new `dataTransform` field, which 3D scenes set. Three new examples are under
`three-objects/`.
