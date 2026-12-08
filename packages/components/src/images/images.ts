import type { ComponentModule } from '@mk7s/holochart-runtime';
import { anchorFraction } from '../shared/placement.ts';
import { axisAffine, type LayerStack } from '../shared/layers.ts';
import { lazyRenderer } from '../shared/lazy-view.ts';
import { shapeDim, type ShapeAxis, type ShapeEnv } from '../shapes/geometry.ts';
import { imagesAttributes, supplyImageDefaults, type FullLayoutImage } from './schema.ts';

/** The defaulted images of a layout. @internal */
export function imagesOf(fullLayout: Record<string, unknown>): FullLayoutImage[] {
  const list = fullLayout['images'];
  return Array.isArray(list) ? (list as FullLayoutImage[]) : [];
}

/** One dimension of an image box: its class axis (undefined: container px) and extent. @internal */
export interface ImageSpan {
  /** Data axis whose linear units `lo`/`hi` are in (`undefined`: container px). */
  readonly axis: ShapeAxis | undefined;
  /** The axis of an axis or domain reference. */
  readonly owner: ShapeAxis | undefined;
  readonly paper: boolean;
  /** Box edges: left/right (x) or top/bottom (y) in screen terms. */
  readonly lo: number;
  readonly hi: number;
}

/**
 * The box of an image along one dimension (plotly.js `images/draw.js`): `pos` is the anchor side
 * of the box, `size` its extent in reference units (range units on data axes, so exponents on log
 * axes, as Plotly).
 * @internal
 */
export function imageSpan(
  ref: string,
  pos: unknown,
  size: number,
  anchor: string,
  letter: 'x' | 'y',
  env: ShapeEnv,
): ImageSpan | undefined {
  const dim = shapeDim(ref, letter, false, undefined, env);
  if (!dim) return undefined;
  const off = -anchorFraction(anchor);
  const base = { axis: dim.axis, owner: dim.owner, paper: dim.paper };
  if (dim.axis) {
    const l = dim.axis.scale.r2l(pos);
    // The box extends in screen direction (right / down) from its anchor side.
    const sgn = Math.sign(axisAffine(dim.axis).m) || 1;
    return { ...base, lo: l + off * size * sgn, hi: l + (off + 1) * size * sgn };
  }
  const p = dim.toClass(pos);
  const w = Math.abs(dim.toClass(size) - dim.toClass(0));
  return { ...base, lo: p + off * w, hi: p + (off + 1) * w };
}

/** Where an image sits in Plotly's layer stack. @internal */
export function imageStack(
  im: Pick<FullLayoutImage, 'layer'>,
  x: ImageSpan,
  y: ImageSpan,
): LayerStack {
  if (im.layer === 'above') return 'upper';
  return x.paper || y.paper ? 'lower' : 'below';
}

/** The layout images component (`layout.images`, E5.6). */
export const imagesComponent: ComponentModule = {
  name: 'images',
  order: 34,
  layoutSchema: { images: imagesAttributes },
  supplyLayoutDefaults(_layoutIn, layoutOut) {
    supplyImageDefaults(layoutOut);
  },
  draw: lazyRenderer({
    name: 'images',
    used: (ctx) =>
      imagesOf(ctx.fullLayout).some((image) => image.visible && typeof image.source === 'string'),
    load: () =>
      import('./view.ts').then(
        ({ ImagesView }) =>
          (ctx) =>
            new ImagesView(ctx),
      ),
  }),
};
