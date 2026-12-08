---
title: Customization
description: The customization cascade, from theme defaults to custom traces, and which layer to use when.
status: complete
---

# Customization

Start with a theme if you want a consistent look across charts. Override only the attributes
that need to differ. For example, set `layout.font` for the figure and `marker.color` for a
single trace, leaving the rest of the theme intact.

- [Themes & templates](/customization/themes-templates) explains how to set shared defaults for
  charts and trace types.
- [Per-point styling](/customization/per-point-styling) shows how to give individual markers
  different colors or sizes. Use [conditional style rules](/fundamentals/conditional-styling)
  instead when the rule should travel with the figure as JSON.
- [Custom markers](/customization/custom-markers) and
  [patterns and textures](/customization/markers-patterns) cover custom shapes and fill treatments.
- [Materials and lighting](/customization/materials-lighting) and
  [extrusion and 2.5D](/customization/extrusion-2-5d) describe which traces support depth,
  materials and a tilted plot view.

If figure attributes cannot express what you need, [add a three.js object to an existing chart](/customization/three-objects).
Use [a custom trace module](/extending/custom-trace) when the data itself needs a new renderer.
