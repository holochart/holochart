---
'@mk7s/holochart-traces-geo': minor
---

`scattergeo` lines on a globe can carry moving particles: `line.flow` with `count` (per line),
`speed` (degrees a second), `size`, `trail`, `color` and `opacity`. Particles run only while the
chart is on screen and stand still under reduced motion; `line.flow.time` freezes them at a set
time for screenshots. Positions are computed on the CPU each frame and drawn in one instanced
draw call.
