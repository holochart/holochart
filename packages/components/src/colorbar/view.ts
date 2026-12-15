/** Draw and handle links in the visible colorbars of a figure. */
import type { RGBA } from '@mk7s/holochart-render';
import type {
  ComponentDrawContext,
  ComponentPointerEvent,
  ComponentUpdatePlan,
  ComponentView,
} from '@mk7s/holochart-runtime';
import type { LabelItem, RectItem } from '../axes/geometry.ts';
import { RectBatch, TextBatch } from '../shared/batches.ts';
import { overlayTransform } from '../shared/host.ts';
import { handleLinkPointer, oracleMeasure } from '../shared/text.ts';
import { buildColorbarScenes } from './colorbar.ts';

/** Draw order in the overlay: above axes and titles, below the legend. */
const ORDER = { rects: 6, text: 7 } as const;

class ColorbarView implements ComponentView {
  readonly #rects: RectBatch;
  readonly #text: TextBatch;

  constructor(ctx: ComponentDrawContext) {
    this.#rects = new RectBatch(ctx, ctx.primitives, ctx.overlay, ORDER.rects);
    this.#text = new TextBatch(ctx, ctx.primitives, ctx.overlay, ORDER.text);
    this.#draw(ctx);
  }

  update(ctx: ComponentDrawContext, plan: ComponentUpdatePlan): void {
    const s = plan.stages;
    const relevant =
      plan.layout ||
      s.has('colorbars') ||
      s.has('style') ||
      s.has('plot') ||
      s.has('calc') ||
      s.has('ticks');
    if (relevant) this.#draw(ctx);
  }

  #draw(ctx: ComponentDrawContext): void {
    const scenes = buildColorbarScenes(ctx, oracleMeasure);
    const rects: RectItem[] = [];
    const borders: { color: RGBA; width: number }[] = [];
    const labels: LabelItem[] = [];
    for (const s of scenes) {
      rects.push(...s.rects);
      borders.push(...s.borders);
      labels.push(...s.labels);
    }
    const t = overlayTransform(ctx.height);
    this.#rects.setTransform(t);
    this.#rects.set(rects, borders);
    this.#text.setTransform(t);
    this.#text.set(labels);
  }

  /** Links in colorbar titles and tick labels (E2.10). */
  handlePointer(event: ComponentPointerEvent): boolean {
    return handleLinkPointer(event, this.#text.linkAt(event.x, event.y));
  }
}

export function createColorbarView(ctx: ComponentDrawContext): ComponentView {
  return new ColorbarView(ctx);
}
