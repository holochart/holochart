---
'@mk7s/holochart-traces-graph': minor
'@mk7s/holochart': minor
---

A group of a `graph` or `graph3d` trace that is hidden through the legend no longer takes part in the layout: the nodes that are left are placed as if the figure had no others, and the axes fit them. Large layered graphs with many cycles are laid out in about half the time and draw narrower: their longest links run straight over the middle of the drawing.
