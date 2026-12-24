/**
 * The hover contour of triangle meshes (`contour` of `mesh3d`, `isosurface` and `volume`): while
 * `contour.show` is on, the level set of the mesh's vertex field through the hovered point, drawn
 * with render's lazily loaded `Line3D` in `contour.color`, `contour.width` px wide, inside the
 * scene's axis ranges. Hover finds the view's contour by calc ({@link HOVER_CONTOURS}).
 */
import { toRGBA, type FullTrace } from '@mk7s/holochart-core';
import { loadLinesMarkers3D, type Line3D, type RGBA } from '@mk7s/holochart-render';
import type { TracePlotContext } from '@mk7s/holochart-runtime';
import { sceneClip } from '../scene/clip.ts';
import type { SceneCalc } from '../scene/layout.ts';
import type { Scene3D } from '../scene/scene.ts';
import { clipContour } from './clip-contour.ts';
import { isoSegments, type TriangleMesh } from './level-set.ts';

/** What the hover found: a vertex, or a triangle (cell colors). */
export interface MeshHit {
  readonly kind: 'vertex' | 'cell';
  readonly index: number;
}

/** The mesh a contour runs over, its values per vertex, and what counts as on the level. */
export interface ContourField {
  readonly mesh: TriangleMesh;
  readonly field: ArrayLike<number>;
  readonly tolerance?: number;
}

/** Views listening to hover, by calc. */
export const HOVER_CONTOURS = new WeakMap<object, (hit: MeshHit | null) => void>();

/** The level of the contour through `hit`: the vertex value, or a triangle's mean. */
export function contourLevel({ mesh, field }: ContourField, hit: MeshHit): number {
  if (hit.kind === 'vertex') return field[hit.index]!;
  let sum = 0;
  for (let k = 0; k < 3; k++) sum += field[mesh.triangles[hit.index * 3 + k]!]!;
  return sum / 3;
}

/** The line's style, or null without `contour.show`. */
function contourStyle(trace: FullTrace): { color: RGBA; width: number } | null {
  const c = trace['contour'] as Record<string, unknown> | undefined;
  if (!c || c['show'] !== true) return null;
  const color = (typeof c['color'] === 'string' ? toRGBA(c['color']) : null) ?? [0, 0, 0, 1];
  const width = Number(c['width']);
  return { color: [color[0], color[1], color[2], 1], width: width > 0 ? width : 2 };
}

/** See the module comment. A view calls `update` with its own, and `clear` when it drops its mesh. */
export class HoverContour<Calc extends SceneCalc> {
  readonly #fieldOf: (trace: FullTrace, calc: Calc) => ContourField;
  #ctx: TracePlotContext<Calc> | undefined;
  #scene: Scene3D | undefined;
  #calc: Calc | undefined;
  #field: ContourField | undefined;
  #hit: MeshHit | null = null;
  #line: Line3D | undefined;
  #loading = false;

  constructor(fieldOf: (trace: FullTrace, calc: Calc) => ContourField) {
    this.#fieldOf = fieldOf;
  }

  update(ctx: TracePlotContext<Calc>, scene: Scene3D): void {
    this.#ctx = ctx;
    this.#scene = scene;
    if (ctx.calc !== this.#calc) {
      this.#forget();
      this.#calc = ctx.calc;
      HOVER_CONTOURS.set(ctx.calc, (hit) => this.hover(hit));
    }
    this.#draw();
  }

  /** The hovered element changed (null: hover left the mesh). */
  hover(hit: MeshHit | null): void {
    const prev = this.#hit;
    if (prev?.kind === hit?.kind && prev?.index === hit?.index) return;
    this.#hit = hit;
    if (this.#ctx && contourStyle(this.#ctx.trace)) {
      this.#draw();
      this.#ctx.invalidate();
    }
  }

  /** Remove the line and stop listening (the mesh is gone or moved to another scene). */
  clear(ctx: TracePlotContext<Calc>): void {
    if (this.#line) ctx.remove(this.#line);
    this.#line = undefined;
    this.dispose();
  }

  /** Stop listening; the chart disposes the line with the trace's other objects. */
  dispose(): void {
    this.#forget();
    this.#scene = undefined;
  }

  #forget(): void {
    if (this.#calc) HOVER_CONTOURS.delete(this.#calc);
    this.#calc = undefined;
    this.#field = undefined;
    this.#hit = null;
  }

  #draw(): void {
    const ctx = this.#ctx;
    const scene = this.#scene;
    const calc = this.#calc;
    if (!ctx || !scene || !calc) return;
    const style = contourStyle(ctx.trace);
    if (!this.#line) {
      if (style) this.#load();
      return;
    }
    const hit = this.#hit;
    if (!style || !hit) {
      this.#line.update({ x: [], y: [], z: [] });
      return;
    }
    const f = (this.#field ??= this.#fieldOf(ctx.trace, calc));
    const segments = isoSegments(f.mesh, f.field, contourLevel(f, hit), f.tolerance);
    this.#line.update({ ...clipContour(segments, sceneClip(scene.layout)), ...style });
    this.#line.setTransform(scene.transform);
    this.#line.object.renderOrder = ctx.index;
  }

  #load(): void {
    if (this.#loading) return;
    this.#loading = true;
    void loadLinesMarkers3D().then((m) => {
      this.#loading = false;
      const ctx = this.#ctx;
      const scene = this.#scene;
      if (this.#line || !ctx || !scene) return;
      const line = m.createLine3D(ctx.primitives, { x: [], y: [], z: [] });
      // Over the triangles it lies on (a slight depth bias instead of z-fighting).
      line.material.polygonOffset = true;
      line.material.polygonOffsetFactor = -2;
      line.material.polygonOffsetUnits = -2;
      this.#line = line;
      ctx.add(line, scene.viewport);
      this.#draw();
      ctx.invalidate();
    });
  }
}
