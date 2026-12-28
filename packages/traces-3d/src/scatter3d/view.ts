/**
 * The `scatter3d` view (plan E14.2), drawn with M6 wave 0's 3D primitives (render's lazily loaded
 * 3D chunk) in the trace's scene viewport, positions in linear coordinates under the scene's
 * transform (RTC-encoded by the primitives, so dates keep their precision):
 *
 * | Part                   | Primitive                                              | Picked |
 * | ---------------------- | ------------------------------------------------------ | ------ |
 * | markers (`sprite`)     | `Markers3D`: SDF symbols, one instanced draw call      | yes    |
 * | markers (`sphere`)     | `SphereSet`: ray-cast lit spheres, one draw call       | yes    |
 * | lines                  | `Line3D`: screen-space width and dashes, one draw call | yes    |
 * | lines (`tube`, `ribbon`) | the lazily loaded mesh primitive, lit (`line-mesh.ts`) | yes    |
 * | text                   | `TextPrimitive`, `billboard` + `screen` sizing         | no     |
 * | error bars             | one gapped `Line3D` for all three axes                 | no     |
 * | projections (shadows)  | one `Markers3D` per axis, on its far wall              | no     |
 * | `surfaceaxis` surface  | a three.js mesh through the points (Delaunay)          | no     |
 *
 * Opaque markers and lines write depth (the default look); translucent markers (`opacity < 1`)
 * blend and are sorted back to front as the camera moves. A camera move re-renders only, except
 * for the projections, which move to the walls that face the camera when those flip. Tube and
 * ribbon lines (`line.render`, E14.10) are built in scene units, so they are rebuilt when the
 * scene's transform changes (layout passes), not when the camera moves.
 */
import {
  createLazyMeshPrimitive,
  createTextPrimitive,
  linesMarkers3DModule,
  type LazyMeshPrimitive,
  type LinesMarkers3DModule,
  type Line3D,
  type MarkerData,
  type Markers3D,
  type Primitive,
  type SphereData,
  type SphereSet,
  type TextPrimitive,
} from '@mk7s/holochart-render';
import {
  type TracePlotContext,
  type TraceRenderer,
  type TraceUpdatePlan,
  type TraceView,
} from '@mk7s/holochart-runtime';
import { markerStyle, type ScatterCalc } from '@mk7s/holochart-traces-basic';
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  SRGBColorSpace,
} from 'three';
import { sceneMeshLighting } from '../scene/lighting-attributes.ts';
import { sceneOf } from '../scene/layout-defaults.ts';
import {
  invalidateScenePicks,
  registerScenePickable,
  unregisterScenePickable,
} from '../scene/pick.ts';
import { acquireScene, type Scene3D } from '../scene/scene.ts';
import { farWalls } from '../scene/far-walls.ts';
import type { Scatter3dCalc } from './calc.ts';
import { hasLines3d, hasMarkers3d, hasText3d } from './mode.ts';
import { surfaceTriangles } from './surface.ts';
import { ScatterClip } from './clip-view.ts';

import {
  fillMarkerLists,
  opacityOf,
  lineWidth3d,
  pointsInside,
  lineColors,
  textLabels3d,
  errorSegments,
  lineRender3d,
  lineMesh3d,
} from './plot-data.ts';
import { rgba } from '../shared/values.ts';

const WORLD = { scaleX: 1, scaleY: 1, scaleZ: 1, offsetX: 0, offsetY: 0, offsetZ: 0 };
type Container = Record<string, unknown>;

const FULL: TraceUpdatePlan = { calc: true, plot: true, style: true, transform: true };

/** Translucent markers above this count are not depth-sorted (the CPU sort would stall). */
const MAX_SORTED = 200_000;

/** Render order of the trace's parts (after the axes' walls and lines, which draw at −3 / −2). */
function orders(index: number): { surface: number; lines: number; markers: number; text: number } {
  const base = 10 + index * 8;
  return { surface: base, lines: base + 1, markers: base + 2, text: base + 3 };
}

/** A three.js mesh as a runtime-tracked primitive (the `surfaceaxis` surface). */
class MeshPrimitive implements Primitive<never> {
  readonly object: Mesh<BufferGeometry, MeshBasicMaterial>;
  constructor() {
    this.object = new Mesh(
      new BufferGeometry(),
      new MeshBasicMaterial({ side: DoubleSide, transparent: true }),
    );
    this.object.frustumCulled = false;
  }
  update(): void {}
  setTransform(): void {}
  setViewport(): void {}
  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}

/** The linear coordinate of axis `d`'s far wall (see `farWalls`). */
function wallLinear(scene: Scene3D, d: number, side: 0 | 1): number {
  const t = scene.transform;
  const a = scene.layout.aspect[d]!;
  const world = side ? a / 2 : -a / 2;
  const scale = d === 0 ? t.scaleX : d === 1 ? t.scaleY : t.scaleZ;
  const offset = d === 0 ? t.offsetX : d === 1 ? t.offsetY : t.offsetZ;
  return (world - offset) / (scale || 1);
}

class Scatter3dView implements TraceView<Scatter3dCalc> {
  readonly #clip = new ScatterClip();
  #ctx: TracePlotContext<Scatter3dCalc>;
  #scene: Scene3D | undefined;
  #offCamera: (() => void) | undefined;
  #markers: Markers3D | SphereSet | undefined;
  #markersKind = '';
  #line: Line3D | undefined;
  /** Tube or ribbon line (`line.render`), with its light rig subscription and build key. */
  #lineMesh: LazyMeshPrimitive | undefined;
  #offLineRig: (() => void) | undefined;
  #lineMeshKey = '';
  #errors: Line3D | undefined;
  #text: TextPrimitive | undefined;
  readonly #shadows: (Markers3D | undefined)[] = [undefined, undefined, undefined];
  /** The points markers and text are drawn for (`pointsInside`), and the calc they are from. */
  #shown: Pick<Scatter3dCalc, 'length' | 'x' | 'y' | 'z'> | undefined;
  #shownOf: Scatter3dCalc | undefined;
  #wallKey = '';
  #surface: MeshPrimitive | undefined;
  #surfaceKey = '';

  constructor(ctx: TracePlotContext<Scatter3dCalc>) {
    this.#ctx = ctx;
    this.#sync(FULL);
  }

  update(ctx: TracePlotContext<Scatter3dCalc>, plan: TraceUpdatePlan): void {
    this.#ctx = ctx;
    this.#sync(plan);
  }

  dispose(): void {
    this.#offCamera?.();
    this.#clear();
  }

  // ---- internals ----------------------------------------------------------------------------

  #sync(plan: TraceUpdatePlan): void {
    const ctx = this.#ctx;
    const scene = acquireScene(ctx, sceneOf(ctx.trace), ctx.calc.scene);
    if (!scene) return;
    let full = plan.calc || plan.plot;
    if (scene !== this.#scene) {
      this.#offCamera?.();
      this.#clear();
      this.#scene = scene;
      this.#offCamera = scene.onCameraChange(() => this.#placeShadows(false));
      full = true;
    }
    const m3d = linesMarkers3DModule();
    if (!m3d) throw new Error('Scatter3d primitive module is not loaded');
    // Points that move in or out of the axis ranges change the markers' and labels' data.
    const shown = pointsInside(
      ctx.calc,
      scene.layout.axes.map((a) => a.range),
    );
    if (shown !== ctx.calc || this.#shown !== this.#shownOf) full ||= plan.transform;
    this.#shown = shown;
    this.#shownOf = ctx.calc;
    if (full) this.#build(m3d, scene);
    else if (plan.style) this.#restyle(scene);
    const t = scene.transform;
    for (const p of this.#parts()) p.setTransform(t);
    if (full || plan.transform || plan.style) {
      this.#placeShadows(true);
      this.#placeSurface(scene, full);
      this.#placeLineMesh(scene, full || plan.style);
    }
    this.#clip.update(scene.layout.aspect);
    for (const primitive of [this.#line, this.#errors]) {
      if (primitive) this.#clip.primitive(primitive);
    }
    // A projected sprite is anchored on a wall. Its screen-facing quad can extend across
    // that plane; clip only the two axes along the wall, retaining the complete glyph.
    for (let d = 0; d < 3; d++) {
      const shadow = this.#shadows[d];
      if (shadow) this.#clip.primitive(shadow, d);
    }
    if (this.#surface) this.#clip.tree(this.#surface.object);
    // Everything the pick ids refer to may have changed: hover picks again.
    invalidateScenePicks(scene);
    ctx.invalidate();
  }

  #parts(): Primitive<unknown>[] {
    const out: Primitive<unknown>[] = [];
    for (const p of [this.#markers, this.#line, this.#errors, this.#text, ...this.#shadows]) {
      if (p) out.push(p as Primitive<unknown>);
    }
    return out;
  }

  #remove(p: Primitive<unknown> | undefined): undefined {
    if (!p) return undefined;
    if (this.#scene) unregisterScenePickable(this.#scene, p as Markers3D);
    this.#ctx.remove(p);
    return undefined;
  }

  #clear(): void {
    this.#markers = this.#remove(this.#markers);
    this.#markersKind = '';
    this.#line = this.#remove(this.#line);
    this.#errors = this.#remove(this.#errors);
    this.#text = this.#remove(this.#text);
    for (let d = 0; d < 3; d++) this.#shadows[d] = this.#remove(this.#shadows[d]);
    this.#surface = this.#remove(this.#surface);
    this.#surfaceKey = '';
    this.#wallKey = '';
    this.#removeLineMesh();
  }

  #removeLineMesh(): void {
    this.#offLineRig?.();
    this.#offLineRig = undefined;
    this.#lineMesh = this.#remove(this.#lineMesh);
    this.#lineMeshKey = '';
  }

  #markerData(): { style: Partial<MarkerData>; translucent: boolean } {
    const { trace, calc, fullLayout } = this.#ctx;
    const style = markerStyle(fillMarkerLists(trace, calc.length), {
      calc: { length: calc.length, markerSize: calc.markerSize } as unknown as ScatterCalc,
      fullLayout,
    });
    const opacity = typeof style.opacity === 'number' ? style.opacity : 1;
    return { style, translucent: opacity < 1 };
  }

  #build(m3d: LinesMarkers3DModule, scene: Scene3D): void {
    const ctx = this.#ctx;
    const { trace, calc } = ctx;
    const order = orders(ctx.index);
    const mode = trace['mode'];
    const pos = { x: calc.x, y: calc.y, z: calc.z };
    const shown = this.#shown ?? calc;
    const at = { x: shown.x, y: shown.y, z: shown.z };

    // Markers.
    if (hasMarkers3d(mode)) {
      const { style, translucent } = this.#markerData();
      const sphere = (trace['marker'] as Container | undefined)?.['render'] === 'sphere';
      const sorted = translucent && calc.length <= MAX_SORTED;
      const kind = `${sphere ? 'sphere' : 'sprite'}:${sorted}`;
      if (kind !== this.#markersKind) {
        this.#markers = this.#remove(this.#markers);
        this.#markersKind = kind;
        const options = { depthSort: sorted, renderOrder: order.markers };
        this.#markers = sphere
          ? m3d.createSpheres(ctx.primitives, {}, options)
          : m3d.createMarkers3D(ctx.primitives, {}, options);
        ctx.add(this.#markers, scene.viewport);
      }
      if (sphere) (this.#markers as SphereSet).update({ ...at, ...sphereStyle(style) });
      else (this.#markers as Markers3D).update({ ...at, ...style });
      registerScenePickable(scene, this.#markers!, ctx.index);
    } else {
      this.#markers = this.#remove(this.#markers);
      this.#markersKind = '';
    }

    // Lines (tubes and ribbons: #placeLineMesh).
    if (lineRender3d(trace) !== 'screen') this.#line = this.#remove(this.#line);
    else if (hasLines3d(mode)) {
      const line = (trace['line'] ?? {}) as Container;
      const data = {
        ...pos,
        connectGaps: trace['connectgaps'] === true,
        color: lineColors(trace, calc.length, ctx.fullLayout),
        width: lineWidth3d(line),
        dash: typeof line['dash'] === 'string' ? line['dash'] : 'solid',
        opacity: opacityOf(trace),
        join: 'round' as const,
      };
      if (!this.#line) {
        this.#line = m3d.createLine3D(ctx.primitives, data, { renderOrder: order.lines });
        ctx.add(this.#line, scene.viewport);
      } else this.#line.update(data);
      registerScenePickable(scene, this.#line, ctx.index);
    } else this.#line = this.#remove(this.#line);

    // Error bars.
    const errors = errorSegments(trace, calc);
    if (errors) {
      const data = { ...errors, join: 'bevel' as const };
      if (!this.#errors) {
        this.#errors = m3d.createLine3D(ctx.primitives, data, { renderOrder: order.lines });
        ctx.add(this.#errors, scene.viewport);
      } else this.#errors.update(data);
    } else this.#errors = this.#remove(this.#errors);

    // Text.
    if (hasText3d(mode)) {
      const labels = textLabels3d(trace, shown);
      if (!this.#text) {
        this.#text = createTextPrimitive(ctx.primitives, {
          mode: 'billboard',
          sizing: 'screen',
          labels,
        });
        this.#text.object.renderOrder = order.text;
        ctx.add(this.#text, scene.viewport);
      } else this.#text.update({ labels });
    } else this.#text = this.#remove(this.#text);

    // Projections (created here, placed by #placeShadows).
    const projection = (trace['projection'] ?? {}) as Container;
    for (let d = 0; d < 3; d++) {
      const p = projection[['x', 'y', 'z'][d]!] as Container | undefined;
      const show = hasMarkers3d(mode) && p?.['show'] === true;
      if (show && !this.#shadows[d]) {
        const shadow = m3d.createMarkers3D(ctx.primitives, {}, { renderOrder: order.surface });
        this.#shadows[d] = shadow;
        ctx.add(shadow, scene.viewport);
      } else if (!show) this.#shadows[d] = this.#remove(this.#shadows[d]);
    }
    this.#wallKey = '';
  }

  #restyle(scene: Scene3D): void {
    const { trace, calc, fullLayout } = this.#ctx;
    const m = this.#markers;
    if (m) {
      const { style, translucent } = this.#markerData();
      const sorted = translucent && calc.length <= MAX_SORTED;
      if (!this.#markersKind.endsWith(`:${sorted}`)) {
        this.#build(linesMarkers3DModule()!, scene);
        return;
      }
      if (this.#markersKind.startsWith('sphere')) (m as SphereSet).update(sphereStyle(style));
      else (m as Markers3D).update(style);
    }
    if (this.#line) {
      const line = (trace['line'] ?? {}) as Container;
      this.#line.update({
        color: lineColors(trace, calc.length, fullLayout),
        width: lineWidth3d(line),
        dash: typeof line['dash'] === 'string' ? line['dash'] : 'solid',
        opacity: opacityOf(trace),
      });
    }
    const errors = errorSegments(trace, calc);
    if (errors && this.#errors) this.#errors.update({ color: errors.color, width: errors.width });
    if (this.#text) this.#text.update({ labels: textLabels3d(trace, this.#shown ?? calc) });
  }

  /** Put the projections on the far walls; `force`: also restyle (else only when walls flip). */
  #placeShadows(force: boolean): void {
    const scene = this.#scene;
    if (!scene || !this.#shadows.some(Boolean)) return;
    const walls = farWalls(scene);
    const key = walls.join('');
    if (!force && key === this.#wallKey) return;
    this.#wallKey = key;
    const { trace, calc } = this.#ctx;
    const { style } = this.#markerData();
    const projection = (trace['projection'] ?? {}) as Container;
    for (let d = 0; d < 3; d++) {
      const shadow = this.#shadows[d];
      if (!shadow) continue;
      const p = (projection[['x', 'y', 'z'][d]!] ?? {}) as Container;
      const scale = typeof p['scale'] === 'number' ? p['scale'] : 2 / 3;
      const alpha = typeof p['opacity'] === 'number' ? p['opacity'] : 1;
      const wall = wallLinear(scene, d, walls[d]!);
      const coords = [calc.x, calc.y, calc.z].map((c, k) =>
        k === d ? new Float64Array(calc.length).fill(wall) : c,
      );
      const size = style.size ?? 8;
      shadow.update({
        ...style,
        x: coords[0]!,
        y: coords[1]!,
        z: coords[2]!,
        size: typeof size === 'number' ? size * scale : Float32Array.from(size, (s) => s * scale),
        opacity:
          typeof style.opacity === 'number'
            ? style.opacity * alpha
            : Float32Array.from(style.opacity ?? [], (o) => o * alpha),
      });
      shadow.setTransform(scene.transform);
    }
    this.#ctx.invalidate();
  }

  /** The tube or ribbon line (`line.render`), rebuilt when the transform changed or `force`. */
  #placeLineMesh(scene: Scene3D, force: boolean): void {
    const { trace, calc, fullLayout } = this.#ctx;
    if (lineRender3d(trace) === 'screen') {
      this.#removeLineMesh();
      return;
    }
    const t = scene.transform;
    const key = [t.scaleX, t.offsetX, t.scaleY, t.offsetY, t.scaleZ, t.offsetZ].join(',');
    const aspect = scene.layout.aspect;
    const clip = {
      min: [-aspect[0] / 2, -aspect[1] / 2, -aspect[2] / 2] as [number, number, number],
      max: [aspect[0] / 2, aspect[1] / 2, aspect[2] / 2] as [number, number, number],
    };
    if (this.#lineMesh && !force && key === this.#lineMeshKey) {
      this.#lineMesh.update({ clip });
      return;
    }
    this.#lineMeshKey = key;
    const mesh = lineMesh3d(trace, calc, scene, fullLayout);
    const line = (trace['line'] ?? {}) as Container;
    const data = {
      positions: mesh.positions,
      clip,
      origin: mesh.origin,
      indices: mesh.indices,
      normals: mesh.normals,
      color: mesh.colors,
      opacity: opacityOf(trace),
      ...sceneMeshLighting(line, () => this.#ctx.invalidate()),
    };
    if (!this.#lineMesh) {
      this.#lineMesh = createLazyMeshPrimitive(this.#ctx.primitives, data);
      this.#lineMesh.object.name = `holochart:line3d-${lineRender3d(trace)}`;
      this.#ctx.add(this.#lineMesh, scene.viewport);
      this.#offLineRig = scene.useLightRig(this.#lineMesh);
    } else this.#lineMesh.update(data);
    // Hover maps a picked vertex to the point it was built around.
    this.#lineMesh.object.userData['hcPointIndex'] = mesh.pointIndex;
    this.#lineMesh.object.renderOrder = orders(this.#ctx.index).lines;
    this.#lineMesh.setTransform(WORLD);
    registerScenePickable(scene, this.#lineMesh, this.#ctx.index);
  }

  /** The `surfaceaxis` surface, triangulated in scene units (so per layout, when they change). */
  #placeSurface(scene: Scene3D, full: boolean): void {
    const { trace, calc } = this.#ctx;
    const axis = trace['surfaceaxis'];
    if (typeof axis !== 'number' || axis < 0 || axis > 2) {
      this.#surface = this.#remove(this.#surface);
      this.#surfaceKey = '';
      return;
    }
    const t = scene.transform;
    const key = [t.scaleX, t.offsetX, t.scaleY, t.offsetY, t.scaleZ, t.offsetZ].join(',');
    if (!this.#surface) {
      this.#surface = new MeshPrimitive();
      this.#surface.object.renderOrder = orders(this.#ctx.index).surface;
      this.#ctx.add(this.#surface, scene.viewport);
    }
    const mesh = this.#surface.object;
    if (full || key !== this.#surfaceKey) {
      this.#surfaceKey = key;
      const surface = surfaceTriangles(calc.x, calc.y, calc.z, axis, t);
      const geometry = mesh.geometry;
      geometry.setAttribute('position', new BufferAttribute(surface.positions, 3));
      geometry.setIndex(new BufferAttribute(surface.index, 1));
      geometry.computeBoundingSphere();
    }
    const c = rgba(trace['surfacecolor'], [0.12, 0.47, 0.71, 1]);
    const alpha = c[3] * opacityOf(trace);
    mesh.material.color.setRGB(c[0], c[1], c[2], SRGBColorSpace);
    mesh.material.opacity = alpha;
    const opaque = alpha >= 1;
    mesh.material.transparent = !opaque;
    mesh.material.depthWrite = opaque;
  }
}

/** Marker style → sphere data (colors, colorscale, px diameters, opacity). */
function sphereStyle(style: Partial<MarkerData>): Partial<SphereData> {
  const out: Partial<SphereData> = {};
  if (style.size !== undefined) out.size = style.size;
  if (style.opacity !== undefined) out.opacity = style.opacity;
  if (style.color !== undefined) out.color = style.color;
  out.colorValues = style.colorValues ?? null;
  out.colorscale = style.colorscale ?? null;
  if (style.cmin !== undefined) out.cmin = style.cmin;
  if (style.cmax !== undefined) out.cmax = style.cmax;
  if (style.cmid !== undefined) out.cmid = style.cmid;
  if (style.reversescale !== undefined) out.reversescale = style.reversescale;
  return out;
}

export const scatter3dRenderer: TraceRenderer<Scatter3dCalc> = {
  create: (ctx) => new Scatter3dView(ctx),
};
