---
title: Adding your own three.js objects
description: Put your own three.js meshes, lines and groups in a chart's data space, where they follow zoom, pan and the 3D camera, are picked with objectsAt and appear in image exports.
status: complete
since: 0.1.0-alpha.1
milestone: M7
---

# Adding your own three.js objects

A Holochart chart is a three.js scene. `chart.addObject` puts your own `Object3D` (a mesh, a
group, a line, a model loaded with `GLTFLoader`) in the chart's **data space**. The chart keeps it
lined up with the axes:

- it follows zoom, pan, relayout and resizes;
- in a 3D scene, it follows the aspect ratio and turns with the camera;
- it is drawn in `toImage` and `downloadImage`, in every format.

```ts
import { createChart } from '@mk7s/holochart';
import { CircleGeometry, Mesh, MeshBasicMaterial } from 'three';

const chart = createChart(el, { data, layout });

const dot = new Mesh(new CircleGeometry(8), new MeshBasicMaterial({ color: 'tomato' }));
dot.position.set(3, 42, 0); // x = 3, y = 42 on the 'xy' subplot
const handle = chart.addObject(dot, { scale: 'pixels' }); // 16 px across at any zoom

dot.material.color.set('gold');
handle.invalidate(); // draw a frame after changing the object
handle.remove(); // take it out; it is not disposed
```

## Where an object lives

| `subplot`                    | The object's coordinates                                               |
| ---------------------------- | ---------------------------------------------------------------------- |
| `'xy'` (default), `'x2y'`, … | Data coordinates of a cartesian subplot: x, y, and z towards you.      |
| `'scene'`, `'scene2'`, …     | Data coordinates of a 3D scene: x, y, z, with z up.                    |
| `'polar'`, `'polar2'`, …     | `r`, `theta`.                                                          |
| `'geo'`, `'geo2'`, …         | Longitude and latitude in degrees.                                     |
| `'paper'`                    | CSS px of the whole chart, from its bottom-left corner. Nothing moves. |

Positions use each axis' linear value:

- numbers on linear axes;
- ms since the epoch on date axes (`Date.UTC(2025, 0, 1)`);
- the index on category axes;
- `log10` of the value on log axes.

Use the radial axis's linear value for polar `r` and radians for `theta`. On a categorical
angular axis, use the category index for `theta`. For geographic subplots, the first two
position components are longitude and latitude.

## How an object scales

`scale` decides what an object's own units are:

- `'data'` (default): data units on every axis. The object stretches with zoom, like a trace.
  Use it for things that are data: a terrain, a region, a fitted surface.
- `'pixels'`: only its `position` is in data. Its size stays in CSS px in 2D, or in scene units in
  3D. Use it for glyphs, labels and models that should keep their shape.

A 3D scene's box is 1 unit across for each unit of its aspect ratio. A model 0.1 units tall is
about a tenth of the box's height, whatever the axes' ranges.

On polar and geographic subplots, `scale: 'data'` projects every vertex of a mesh, line or
points object with a CPU-readable `BufferGeometry`. The object's own transform and its parent
groups place the vertices in data space. The third component orders the projected geometry in
the overlay's CSS pixel space. Projected objects draw in a layer above the native chart.
Use enough vertices to follow curves in the projection.

Lines keep the visible part of a segment at a polar plot edge or a geographic horizon. The chart
locates the edge between a visible endpoint and a hidden one. If both ends are hidden, it checks
the midpoint and clips both ends when the midpoint projects. For meshes, the chart clips each
face with a visible vertex. Picks still report the original face and its vertex weights.

On world maps, lines and mesh faces split at the antimeridian of the current view. Use unwrapped
longitudes such as 165° and 195° across the seam. The chart follows the supplied data coordinates
between vertices and clips each piece to the subplot's visible rectangle, including in image exports.

## Picking

`chart.objectsAt(x, y)` lists the added objects under a point, nearest first. The point is in the
chart element's CSS px, from its top-left corner. Each hit carries:

- the added `object` (the mesh hit may be one of its children);
- three.js' `Intersection`;
- the hit point in data coordinates, as `data`.

The code that places and picks objects is a small chunk that loads with the first `addObject`.
Until it has loaded (usually before the next frame), nothing is drawn and `objectsAt` returns
an empty list. Image export waits for it. If you self-host the script-tag build, serve
`holochart-objects.iife.min.js` alongside `holochart.iife.min.js`.

```ts
el.addEventListener('pointermove', (event) => {
  const box = el.getBoundingClientRect();
  const [hit] = chart.objectsAt(event.clientX - box.left, event.clientY - box.top);
  if (hit) console.log('over', hit.object.name, 'at', hit.data);
});
```

## Examples

### A custom glyph

Stars at the monthly highs of a series, 18 px across at any zoom. Hover one to pick it.

<Example id="three-objects/custom-glyph" />

### An annotation model

A pin made of three.js primitives, anchored at a cluster of a `scatter3d`. It is sized in scene
units, so it keeps its shape although the axes' ranges differ by a factor of 10,000.

<Example id="three-objects/annotation-model" />

### A terrain under a `scatter3d`

A height field built in data units (km and m) under a scatter of weather stations.

<Example id="three-objects/terrain" />

## Ownership

The objects stay yours:

- `remove()` takes an object out without disposing it.
- Destroying the chart or re-creating its renderer doesn't dispose it either.
- Dispose of geometries and materials yourself when you are done with them.

Image export draws clones of the objects. The clones share the supplied geometry and materials.
Per-vertex projection uses a separate geometry owned and disposed by the chart.

## Limits

- Data-sized point geometries on polar and geographic subplots draw when every vertex projects.
  Subdivide long segments and faces to follow the curvature between sampled points. Segments and
  faces split at the antimeridian and at cuts in Guyou, Gringorten and both quincuncial projections.
  Subdivide geometry that spans several cuts so each segment or face crosses one cut at most.
  Instancing, skinning and morph targets require fixed-size objects on these subplots.
- Ternary and tile-map subplots still need object support. An object whose subplot is absent
  appears when the subplot exists.
- Objects don't take part in hover labels, the legend or autorange. Give the axes a `range` if an
  object reaches beyond the data.
- The chart doesn't promise lights for your objects. A 2D subplot has none. Use
  `MeshBasicMaterial`, or add a light to your object.

## The rest of the scene

`addObject` covers what most charts need. For more control:

- `chart.three` gives the renderer, the overlay scene and each subplot's viewport.
- `chart.getTraceObjects(i)` gives the objects that trace `i` draws with.
- The `beforerender` event fires before every frame.

Use the same `three` as Holochart (it is a peer dependency). With two copies of three.js,
`instanceof` checks fail and objects from one copy don't render in the other.

See also [Core concepts](/getting-started/core-concepts#escape-hatches).
