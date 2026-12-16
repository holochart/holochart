/**
 * The layout images component (plan E5.6): `layout.images[]` pictures (logos, backgrounds) in
 * paper, domain or data coordinates.
 *
 * Each image is one textured quad (`ImagePrimitive`) per placement (see `shared/layers.ts`). The
 * box is kept in class coordinates (axis linear units, or container px), so zoom and pan only set a
 * transform; the primitive fits the picture in its box in screen px (`contain` / `fill` /
 * `stretch`). Pictures load asynchronously: the primitive's `ready` promise holds `chart.ready`
 * until they are drawn, and a failed load warns once and draws nothing.
 */
import { createImagePrimitive, type ImageFit, type ImagePrimitive } from '@mk7s/holochart-render';
import type {
  ComponentDrawContext,
  ComponentUpdatePlan,
  ComponentView,
} from '@mk7s/holochart-runtime';
import { anchorFraction } from '../shared/placement.ts';
import { classTransform, LayerHost } from '../shared/layers.ts';
import type { ShapeEnv } from '../shapes/geometry.ts';
import { subplotOf } from '../shapes/shapes.ts';
import type { FullLayoutImage } from './schema.ts';
import { imagesOf, imageSpan, imageStack } from './images.ts';

/** Plotly `sizing` → the primitive's fit. */
const FIT: Record<FullLayoutImage['sizing'], ImageFit> = {
  contain: 'contain',
  fill: 'cover',
  stretch: 'stretch',
};

export class ImagesView implements ComponentView {
  #ctx: ComponentDrawContext;
  readonly #layers: LayerHost;
  readonly #prims = new Map<string, ImagePrimitive>();

  constructor(ctx: ComponentDrawContext) {
    this.#ctx = ctx;
    this.#layers = new LayerHost(ctx, 'images');
    this.#draw();
  }

  update(ctx: ComponentDrawContext, plan: ComponentUpdatePlan): void {
    this.#ctx = ctx;
    const s = plan.stages;
    if (!plan.layout && !s.has('plot') && !s.has('style') && !s.has('calc')) return;
    this.#draw();
  }

  #draw(): void {
    const ctx = this.#ctx;
    const env: ShapeEnv = { plotArea: ctx.plotArea, axes: ctx.axes };
    const used = new Set<string>();
    this.#layers.begin(ctx);
    for (const im of imagesOf(ctx.fullLayout)) {
      if (!im.visible || typeof im.source !== 'string') continue;
      const x = imageSpan(im.xref, im.x, im.sizex, im.xanchor, 'x', env);
      const y = imageSpan(im.yref, im.y, im.sizey, im.yanchor, 'y', env);
      if (!x || !y || ![x.lo, x.hi, y.lo, y.hi].every(Number.isFinite)) continue;
      const placements = this.#layers.place({
        stack: imageStack(im, x, y),
        clipX: x.axis,
        clipY: y.axis,
        subplot: subplotOf(ctx.subplots, x.owner, y.owner),
      });
      const data = {
        source: im.source,
        x0: x.lo,
        x1: x.hi,
        y0: y.lo,
        y1: y.hi,
        fit: FIT[im.sizing],
        alignX: anchorFraction(im.xanchor),
        alignY: anchorFraction(im.yanchor),
        opacity: im.opacity,
      };
      for (const p of placements) {
        const key = `${im._index}|${p.key}`;
        used.add(key);
        let prim = this.#prims.get(key);
        if (!prim) {
          prim = createImagePrimitive(ctx.primitives, data);
          ctx.add(prim, p.viewport);
          this.#prims.set(key, prim);
        } else prim.update(data);
        // Later images draw over earlier ones in the same layer.
        prim.object.renderOrder = p.order + Math.max(0, im._index) * 1e-3;
        prim.setTransform(classTransform(x.axis, y.axis, p.world));
      }
    }
    for (const [key, prim] of this.#prims) {
      if (used.has(key)) continue;
      ctx.remove(prim);
      this.#prims.delete(key);
    }
    this.#layers.end();
  }

  dispose(): void {
    for (const prim of this.#prims.values()) this.#ctx.remove(prim);
    this.#prims.clear();
    this.#layers.dispose();
  }
}
