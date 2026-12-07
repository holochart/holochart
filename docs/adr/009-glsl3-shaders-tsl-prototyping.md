# ADR-009: GLSL3 shaders for v1, TSL for prototyping

- **Status:** Accepted (2026-09-23).
- **Date:** 2026-09-23
- **Related stories:** E0.7 (spikes A, B), E2.4–E2.11, E8.8, E16.8; plan §5, §16 Q5, risk R8

## Evidence

- Every M0 primitive (markers, lines, fills, rects, arcs, picking) is GLSL3 on `ShaderMaterial`
  and runs on WebGL2 under both ANGLE/Metal and SwiftShader
  ([spike A](../spikes/a-markers.md), [spike E](../spikes/e-determinism.md)).
- GLSL3 gave the features we rely on (`gl_InstanceID`, `gl_VertexID`, `fwidth`, integer ids for
  picking). TSL remains the path for a later WebGPU renderer (E16.8).

## Context

Holochart's primitives (instanced SDF markers, screen-space lines, rects, arcs, meshes) need custom
shaders. three.js offers two paths: `ShaderMaterial`/`RawShaderMaterial` with GLSL (WebGL2 only), and
TSL (three Shading Language, node materials) which compiles to both GLSL for WebGL2 and WGSL for
`WebGPURenderer`. TSL is the long-term direction of three.js, but its API and WebGL2 fallback are
still evolving (risk R8), and performance-critical, well-understood GLSL techniques (SDF symbols,
`fwidth` anti-aliasing, instanced line joins) are easier to write and debug in GLSL today.

## Decision

- v1 shaders are written in **GLSL3** via `ShaderMaterial` targeting WebGL2. GLSL sources are
  TypeScript template-string modules ([ADR-014](014-glsl-as-typescript-template-modules.md)).
- **New materials are prototyped in TSL** to track its maturity and keep a migration path open.
- `WebGPURenderer` support is **opt-in after v1** (E16.8), with primitives ported to TSL/node
  materials.
- Primitives stay behind our own interfaces so the shader language is an implementation detail.
- Shader hooks (E8.8) expose named GLSL injection points for v1; TSL node hooks come with WebGPU.

## Consequences

### Positive

- Mature, debuggable, well-documented path for the performance-critical primitives in M0–M1.
- No dependency on a moving TSL API for v1.
- TSL prototypes build experience and surface migration problems early.

### Negative

- GLSL shaders will need porting for WebGPU; some work is done twice.
- User shader hooks written in GLSL will not carry over automatically to a TSL/WebGPU backend.
- No WebGPU compute (GPU binning, marching cubes) in v1.

### Follow-ups

- Spikes A (1M SDF markers) and B (thick lines) are written in GLSL; where practical, compare a TSL
  version for performance and code size. Their findings move this ADR to Accepted or Rejected.
- Revisit at each three.js minor release; tie to §16 Q5 (WebGPU timing).

## WebGPU/TSL port inventory (2026-10-12, V2-B3)

The public renderer boundary now uses structural `RendererDriver` and `GpuPickRenderer`
operations, a small `RendererHandle` for canvas/size/frame controls, and structural viewport,
capability and canvas-owner queries. The factory returns a driver rather than a concrete class.
Native access through `Chart.three` and `RenderRoot.three` carries the `three-webgl` discriminator;
PMREM/shadow lighting explicitly accepts that backend. A custom driver without a native renderer
can draw a render root but rejects its native escape hatch. API-report tests reject concrete
renderer types outside a backend-tagged interface. Scene objects and render targets still use
three.js; this boundary and inventory do not implement a WebGPU backend.

The dated source inventory contains **21 non-test TypeScript files mentioning ShaderMaterial**:
20 under `packages/render/src`, plus volume raymarch in `packages/traces-3d/src`. That textual
count includes declarations, shader comments and shared helpers, so it is not a primitive count.
There are **15 material-bearing implementations**, plus `primitives/common.ts`' shared factory,
and **20 material-construction sites** in total, including the shared factory constructor
(19 family construction paths are outside it). Render also has 11
`*.glsl.ts` modules; raymarch, image/raster and text decorations contain inline GLSL.

| Implementation                             | TSL/node-material work                                                                                      |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `render/src/markers/markers.ts`            | Instanced SDF markers, color/symbol atlas, per-instance styles, screen-space expansion and picking variant. |
| `render/src/markers/matrix.ts`             | Matrix-based marker placement using the shared marker shader.                                               |
| `render/src/primitives/line.ts`            | Screen-space joins/caps, dash phase, antialiasing and clipping.                                             |
| `render/src/primitives/line3d.ts`          | Camera projection, near-plane clipping, depth ramp and picking variant.                                     |
| `render/src/primitives/fill.ts`            | Triangulated regions, transformed coordinates, colors and pattern injection.                                |
| `render/src/primitives/rect.ts`            | Instanced rounded rectangles, per-corner radii, borders and patterns.                                       |
| `render/src/primitives/arc.ts`             | Instanced arc/wedge SDFs, stroke, angular clipping and patterns.                                            |
| `render/src/primitives/heatmap.ts`         | Value/presence textures, nonuniform grid lookup, interpolation and colorscale sampling.                     |
| `render/src/primitives/image.ts`           | Image/channel mapping, texture coordinates and transformed placement.                                       |
| `render/src/primitives/raster.ts`          | Precolored raster texture placement and sampling.                                                           |
| `render/src/primitives/mesh.ts`            | Vertex intensity/lighting, normals, clipping/transparency and picking variant.                              |
| `render/src/primitives/spheres.ts`         | Sphere impostor silhouettes, per-fragment depth/lighting and picking variant.                               |
| `render/src/primitives/text-decoration.ts` | Decoration quads placed from the batched-text matrix texture.                                               |
| `render/src/picking/mesh-pick-material.ts` | Object/instance id encoding for pickable meshes.                                                            |
| `traces-3d/src/volume/raymarch.ts`         | 3D texture sampling, ray/box intersection, integration, opacity and volume depth behavior.                  |

Port `common.glsl.ts`' coordinate/screen helpers, `pick.glsl.ts`' integer-id encoding, and
`pattern-code.ts`' injected pattern coverage with the families above. Replace GLSL string hooks
with explicit node composition; preserve their CPU reference math and pixel/hover tests.
Troika batched SDF text is a separate dependency boundary, not another in-house material family;
its WebGPU compatibility must be verified. LightRig's PMREM/environment and shadow setup also
needs a backend implementation even though it is not a custom ShaderMaterial constructor.

CPU geometry preparation, packed point indices, calc workers and resource ownership need no TSL
rewrite. A backend port still must prove derivative-based antialiasing, screen-space sizing,
fragment depth, integer picking, texture formats and context/resource lifecycle on target hardware.

## Alternatives considered

### TSL-only from day one

One shader source for WebGL2 and WebGPU and alignment with three's direction. Rejected for v1
because TSL and its WebGL2 fallback are not yet mature enough to bet the core primitives on, the
debugging story is weaker, and API churn would land directly on the critical path.

## References

- `plan.md` §5 (Shaders row), §6 ADR table, E8.8, E16.8, §16 Q5, risk R8
- [ADR-003](003-three-peer-dependency.md), [ADR-014](014-glsl-as-typescript-template-modules.md)
