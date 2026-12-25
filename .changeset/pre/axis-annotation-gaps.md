---
'@mk7s/holochart': minor
---

Fill gaps in axes and annotations. `tickmode: 'sync'` now aligns the ticks of an overlaying axis
with the axis it overlays. `tickson: 'boundaries'` puts category ticks and grid lines between the
categories, and `labelalias` replaces tick and hover labels (also on polar, 3D scene and gauge
axes). Annotations with `hovertext` show a hover label, styled by `hoverlabel`. `unhover` events
carry the points that were hovered, and `clicktoshow` only reacts to points on the annotation's own
axes.
