---
'@mk7s/holochart-render': minor
'@mk7s/holochart-traces-3d': minor
'@mk7s/holochart': minor
---

Presentation rendering: contact shadows and ambient occlusion for 3D charts, with
`presentation` and `print` presets (`layout.effects`, a Holochart extension, off by default).

- `effects.preset: 'presentation'` or `'print'` turns on soft contact shadows on the floor of
  each 3D scene, and screen-space ambient occlusion in scenes and the 2.5D view. Scenes that
  set no `lighting` get a light rig to match. `shadows`, `shadowopacity`, `ambientocclusion`,
  `aointensity` and `aoradius` override the preset.
- The effects' code is a lazy chunk (render's `loadPresentationEffects`) that loads the first
  time a chart turns an effect on. Image export waits for it.
- Render's `Viewport` takes an optional `pass` (`ViewportPass`) that draws the viewport in
  place of the plain render.

New example: `scene/presentation`.
