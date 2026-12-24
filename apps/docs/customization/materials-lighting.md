---
title: Materials, lighting & effects
description: Light 3D traces with Plotly's lighting model or three.js materials, set up scene lights, shadows and environments, and draw translucent meshes in the right order.
status: complete
---

# Materials, lighting & effects

3D surfaces and meshes (`surface`, `mesh3d`, `isosurface`, `volume`) and extruded 2D charts are
drawn by one mesh primitive. By default it lights them exactly like Plotly, so Plotly figures
look the same. On top of that, Holochart adds three.js materials per trace, scene lights with
shadows and environment maps, and correct compositing of translucent meshes.

::: info Status
The mesh primitive, Plotly's lighting model, the material types, scene light rigs, shadows and
transparency sorting are in place (M6 waves 0 and 1), with the trace attributes (`lighting`,
`lightposition`, `material`) and the scene's `lighting`. Extruded 2D traces (`depth`) take the
same `material` (M6 wave 3, see [Extrusion & 2.5D](/customization/extrusion-2-5d)). Contact
shadows, ambient occlusion and the `presentation` and `print` presets are in place too
(`layout.effects`, backlogv3 V3-D3). Shader hooks and general post-processing follow in M7.
:::

The 3D code loads the first time a figure draws a 3D mesh, so 2D charts don't pay for it.

## Plotly's lighting: `lighting` and `lightposition`

Every trace drawn with a mesh takes Plotly's `lighting` and `lightposition`:

<!-- docs-gates: no-typecheck -->

```ts
createChart(el, {
  data: [
    {
      type: 'surface',
      z: heights,
      lighting: { ambient: 0.6, diffuse: 0.9, specular: 1.2, roughness: 0.2, fresnel: 0.5 },
      lightposition: { x: -1e5, y: 1e5, z: 0 },
      flatshading: false,
    },
  ],
});
```

| Attribute                       | Default                  | What it does                                                                                               |
| ------------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `lighting.ambient`              | 0.8                      | Light reaching every face, 0–1.                                                                            |
| `lighting.diffuse`              | 0.8                      | Light from the light position, by the angle of the face (Lambert), 0–1. Ambient + diffuse is capped at 1.  |
| `lighting.specular`             | 0.05                     | Strength of the white highlight, 0–2.                                                                      |
| `lighting.roughness`            | 0.5                      | Width of the highlight (Beckmann roughness), 0–1: small values give a small, sharp highlight.              |
| `lighting.fresnel`              | 0.2                      | Exponent of the Fresnel factor `(1 − V·N)^fresnel`, 0–5: larger values keep the highlight near the edges.  |
| `lighting.facenormalsepsilon`   | 1e-6                     | With `flatshading`, faces smaller than this get no normal and only ambient light.                          |
| `lighting.vertexnormalsepsilon` | 1e-12                    | Smooth shading: tiny corners are left out of vertex normals, and vertices whose normal vanishes are unlit. |
| `lightposition`                 | `{x: 1e5, y: 1e5, z: 0}` | Where the light is, in clip space: the default is far to the upper right of the screen.                    |

The defaults are plotly.js' for each trace type: `surface` has no normal epsilons and its light
sits at `{x: 10, y: 1e4, z: 0}`; `isosurface` and `volume` default `facenormalsepsilon` to 0.

The model is Plotly's (gl-mesh3d and gl-surface3d): `min(ambient + diffuse · max(N·L, 0), 1) ·
color + specular · cookTorrance(L, V, N, roughness, fresnel)`, computed on the sRGB colors and on
both sides of the surface. Because `lightposition` is in clip space, the light moves with the
camera: when you rotate the scene, the lit side stays the one facing the upper right of the
screen. Colorscales (`intensity`, surface `z`) are sampled per pixel, so color bands stay sharp on
coarse meshes; `intensitymode: 'cell'` colors each face with one value.

<Example id="mesh3d/lighting" />

<Example id="mesh3d/intensity" />

## Material types: `trace.material`

`material.type` (a Holochart extension) switches a trace from Plotly's model to another way of
shading. The other entries of `material` set the matching property of the three.js material:

<!-- docs-gates: no-typecheck -->

```ts
{
  type: 'mesh3d',
  x, y, z, i, j, k,
  color: '#1f77b4',
  material: { type: 'physical', roughness: 0.3, metalness: 0.2, clearcoat: 1, castshadow: true },
}
```

| `type`       | Drawn with                            | Notes                                                                                   |
| ------------ | ------------------------------------- | --------------------------------------------------------------------------------------- |
| `'plotly'`   | Plotly's lighting model (the default) | Uses `lighting` and `lightposition`.                                                    |
| `'flat'`     | No lighting                           | Colors exactly as given, like a 2D chart.                                               |
| `'basic'`    | `MeshBasicMaterial`                   | Unlit, but reflects an environment map.                                                 |
| `'lambert'`  | `MeshLambertMaterial`                 | Diffuse light only.                                                                     |
| `'phong'`    | `MeshPhongMaterial`                   | `shininess` defaults from `lighting.roughness`, `specular` from `lighting.specular`.    |
| `'standard'` | `MeshStandardMaterial`                | Physically based: `roughness` (default `lighting.roughness`), `metalness`, environment. |
| `'physical'` | `MeshPhysicalMaterial`                | Adds `clearcoat`, `sheen`, `transmission`, `ior`, `iridescence`, …                      |
| `'toon'`     | `MeshToonMaterial`                    | `steps` shading bands (default 3).                                                      |
| `'matcap'`   | `MeshMatcapMaterial`                  | Pass a `matcap` texture; without one, three.js' default gradient.                       |

| `material` entry                        | Applies to                                     | Meaning                                                              |
| --------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------- |
| `roughness`, `metalness`                | `standard`, `physical`                         | 0–1. `roughness` defaults to `lighting.roughness`, `metalness` to 0. |
| `shininess`, `specular`                 | `phong`                                        | Highlight sharpness and color (defaults from `lighting`).            |
| `emissive`, `emissiveintensity`         | all lit types                                  | A color the surface gives off whatever the lights.                   |
| `reflectivity`, `envmapintensity`       | environment reflections                        | How much of the scene's `environment` shows.                         |
| `clearcoat`, `clearcoatroughness`       | `physical`                                     | A clear lacquer layer.                                               |
| `transmission`, `ior`, `thickness`      | `physical`                                     | Glass-like surfaces.                                                 |
| `sheen`, `sheencolor`, `sheenroughness` | `physical`                                     | Velvet-like sheen.                                                   |
| `iridescence`                           | `physical`                                     | Thin-film colors.                                                    |
| `steps`                                 | `toon`                                         | Shading bands, 2–16 (default 3).                                     |
| `matcap`                                | `matcap`                                       | URL of a matcap image.                                               |
| `castshadow`, `receiveshadow`           | casting: every type; receiving: three.js types | Shadows of the scene's lights with `castshadow` (below).             |

Colors (`emissive`, `specular`, `sheencolor`) take a CSS color. Attribute names are lowercase, as
in Plotly; they map onto three.js' camelCase properties (`emissiveintensity` →
`emissiveIntensity`). The three.js types are lit by the scene's lights (`scene.lighting` below)
and receive shadows; they map colorscales per vertex (or per face) rather than per pixel.

<Example id="mesh3d/materials" />

The three.js types on a colored surface, each scene with its own light rig (the colorscale is
mapped per vertex):

<Example id="surface/materials" />

## Scene lights: `scene.lighting`

`layout.scene.lighting` (`scene2.lighting`, …; a Holochart extension) replaces Plotly's
per-trace light with a light rig for the scene:

```ts
const layout = {
  scene: {
    lighting: {
      ambient: { color: '#ffffff', intensity: 0.4 },
      directional: [
        { position: { x: 1, y: -1, z: 3 }, intensity: 0.9, castshadow: true },
        { position: { x: 1, y: 1, z: 0 }, space: 'camera', color: '#ffe8cc', intensity: 0.3 },
      ],
      hemisphere: { skycolor: '#dde8ff', groundcolor: '#443322', intensity: 0.3 },
      environment: 'studio',
      shadows: { ground: true, opacity: 0.3 },
    },
  },
};
```

| Attribute                            | Default                               | Meaning                                                                                                                                                              |
| ------------------------------------ | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ambient.color`, `ambient.intensity` | white, 0.8                            | Light reaching every surface.                                                                                                                                        |
| `directional[]`                      | one light at Plotly's `lightposition` | Directional lights; `[]` for none. Each: `color` (white), `intensity` (0.8), `position`, `space`, `castshadow`, `visible`.                                           |
| `directional[].space`                | `'scene'`                             | `position` in scene units (the light shines toward the scene's center), `'camera'` (x right, y up, z toward you: it moves with the view) or Plotly's `'clip'` space. |
| `hemisphere`                         | off                                   | `skycolor`, `groundcolor` and `intensity` (0.5): light from above and below the scene's z axis. On when given.                                                       |
| `environment`                        | none                                  | Image-based light and reflections for `standard`, `physical`, `phong` and `basic`: `'studio'`, `'city'` or an image URL.                                             |
| `environmentintensity`               | 1                                     | Strength of the environment's light.                                                                                                                                 |
| `shadows.ground`                     | `false`                               | A plane just below the axis box catching shadows.                                                                                                                    |
| `shadows.extent`                     | fits the axis box                     | Half-size of the shadowed region, scene units.                                                                                                                       |
| `shadows.mapsize`, `shadows.opacity` | 1024, 0.3                             | Shadow map size (px) and the ground's shadow darkness.                                                                                                               |

Intensities are in Plotly's units: 1 is the full color. Environment images are equirectangular
(an HDR loaded with three.js' `HDRLoader` can be passed to the render light rig directly, see
below).

- **Unset** (the default): traces drawn with Plotly's model keep their own `lightposition` light,
  exactly as in Plotly, and the three.js material types get Plotly's default light (ambient 0.8
  and a light at the default `lightposition`).
- **Set**: the rig lights every trace of the scene. Plotly's model scales its lights by each
  trace's `lighting` (`ambient` scales the ambient and hemisphere lights, `diffuse` and `specular`
  the directional ones) and ignores `lightposition`.

Each scene has its own lights. To give every scene the same ones, put `lighting` in a template's
`layout.scene`: a template's `scene` applies to `scene2`, `scene3`, … too.

**Shadows**: a directional light with `castshadow` renders a shadow map of the traces with
`material.castshadow`; three.js material types with `material.receiveshadow` and the ground plane
show them.

<Example id="scene/lighting" />

## Presentation rendering: `layout.effects`

<Since version="0.1.0-alpha.1" />

`layout.effects` (a Holochart extension) makes a 3D chart look finished for a slide or a report.
It is off by default:

```ts
const layout = {
  effects: { preset: 'presentation' }, // or 'print'
};
```

- **Contact shadows**: a soft shadow of the data on the floor of each 3D scene's axis box. What
  is drawn above the floor is rendered from straight above into a small texture and blurred, so
  every trace casts, whatever its type or material. The shadow is darkest where the data meets
  the floor and fades within a few percent of the box, so it grounds bars and surfaces without
  hiding data. Shadows darken: they show on a light floor (a light template, or a light
  `zaxis.backgroundcolor`), and hardly at all on a dark one.
- **Ambient occlusion**: creases and the places where surfaces meet, such as the foot of a
  column, get darker. It works in screen space: the scene is drawn into an off-screen texture
  with its depth, then each pixel is darkened by how much of the nearby surface rises above it.
  Markers and text that write no depth are left as they are. It applies to 3D scenes and to the
  2.5D view (`layout.view3d`). The 2.5D view gets no contact shadows, because a shadow cast
  straight down would sit behind its prisms.

| Attribute          | Default                               | Meaning                                                                                          |
| ------------------ | ------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `preset`           | `'none'`                              | `'presentation'` (slides, screens) or `'print'` (reports): turns both effects on, with lighting. |
| `shadows`          | on with a preset                      | Contact shadows in 3D scenes.                                                                    |
| `shadowopacity`    | 0.55 (`presentation`), 0.35 (`print`) | Darkness of the shadows where the data meets the floor.                                          |
| `ambientocclusion` | on with a preset                      | Ambient occlusion in 3D scenes and the 2.5D view.                                                |
| `aointensity`      | 1 (`presentation`), 0.7 (`print`)     | Strength of the ambient occlusion, 0–3.                                                          |
| `aoradius`         | 16                                    | How far ambient occlusion looks for surfaces around each pixel, CSS px.                          |

Each attribute you set still wins over the preset's value. A preset also lights every scene that
sets no `lighting` (`scene.lighting` or a template's):

- `presentation`: a key light from the front left and above (tops brightest, the two sides you
  see apart), soft ambient and hemisphere light, and the `'studio'` environment for the three.js
  material types.
- `print`: brighter, flatter light without an environment or reflections, which holds up in grey
  scale.

Presets don't change trace materials: set `material` per trace for metal or gloss.

The effects' code (render's `loadPresentationEffects` and the view) loads the first time a chart
turns an effect on, and image export waits for it. Each effect is a few extra full-screen passes
per frame for the scenes that use it, and nothing for those that don't.

<Example id="scene/presentation" />

## Translucent meshes

A trace with `opacity` below 1 (or translucent colors) is drawn after the opaque ones, farthest
first, without writing depth, so what is behind it shows through. Inside one mesh, triangles are
sorted back to front too each time the view changes (up to 500,000 triangles), so a translucent
surface that folds over itself, or a closed isosurface, composites correctly. Both sides of a
double-sided translucent mesh are drawn: the back faces first, then the front faces.

<Example id="mesh3d/transparency" />

Order-independent transparency for very dense translucent meshes is planned.

## For plugin authors: the mesh primitive

The primitive is available from `@mk7s/holochart-render` for custom 3D traces. It loads its code
on first use; `ready` resolves once it draws:

```ts
import { createLazyMeshPrimitive, createRenderRoot, loadMeshModule } from '@mk7s/holochart-render';

const root = createRenderRoot(el);
const viewport = root.addViewport({ kind: '3d' });
const mesh = createLazyMeshPrimitive(root.context, {
  // xyz per vertex, relative to `origin` (float64) for precision
  positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0.5]),
  indices: new Uint32Array([0, 1, 2, 2, 1, 3]),
  intensity: [0, 1, 2, 3],
  colorscale: [
    [0, [0.27, 0.0, 0.33, 1]],
    [1, [0.99, 0.91, 0.15, 1]],
  ],
  lighting: { specular: 0.5 },
});
viewport.add(mesh);

// A scene-wide light rig (scene.lighting), shared by three.js materials and Plotly's model.
const { createLightRig } = await loadMeshModule();
const rig = createLightRig({ ambient: { intensity: 0.5 }, directional: [{ position: [1, 1, 2] }] });
rig.setCamera(viewport.camera);
viewport.scene.add(rig.object);
rig.attach(root.three, viewport.scene);
mesh.setLightRig(rig);
await mesh.ready;
```

Updates are partial: new colors, intensities or alpha rewrite only their buffer, and `cmin` /
`cmax`, `opacity`, `lighting`, `lightposition` and the clip box are uniforms. The primitive picks
per vertex (or per triangle) through the GPU picker, and `hooks` inject GLSL into its shader, for
example contour lines on a surface.

3D trace modules declare these attributes with the builders of `@mk7s/holochart-traces-3d`
(`sceneLightingAttributes(type)`, `sceneMaterialAttributes`, `supplySceneLightingDefaults`,
`sceneMeshLighting`) and light their meshes with the scene's rig (`scene.useLightRig(mesh)`); see
the module comment of `scene/index.ts`.

## Plotly compatibility

`lighting` and `lightposition` follow plotly.js, with its defaults per trace type, and Plotly's
lighting model draws them. `material`, `scene.lighting`, shadows and `layout.effects` are
Holochart extensions: Plotly figures, which don't set them, look as in Plotly.
