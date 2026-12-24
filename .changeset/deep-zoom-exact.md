---
'@mk7s/holochart-render': minor
'@mk7s/holochart-traces-basic': patch
---

Zooming far into long data, such as one second out of a year, draws points, lines, areas, error bars, bars and candles where they belong. They were up to half a second off, because their positions were too far from the origin they are stored against; the origin now follows the view.

The first frame after hovering could also be drawn from old positions when the data changed in between, for example as an empty 3D scene. Picking no longer holds back that upload.

BREAKING: the experimental `LinePrimitive.splice(x, y, retain)` is now `spliceLine(line, x, y, retain)` from `@mk7s/holochart-render/line-splice`, so charts download it with their streaming code instead of up front.
