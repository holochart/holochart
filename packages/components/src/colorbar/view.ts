import type { RGBA } from '@mk7s/holochart-render';
import type {
  ComponentDrawContext,
  ComponentPointerEvent,
  ComponentUpdatePlan,
  ComponentView,
} from '@mk7s/holochart-runtime';
import type { LabelItem, RectItem } from '../axes/geometry.ts';
import { RectBatch, TextBatch } from '../shared/batches.ts';
import { editEnabled, type updateEditControls } from '../shared/editing.ts';
import { overlayTransform } from '../shared/host.ts';
import { handleLinkPointer, oracleMeasure } from '../shared/text.ts';
import type { buildColorbarScenes } from './colorbar.ts';
import type { ColorbarEntry, ColorbarScene } from './layout.ts';

/** Draw order in the overlay: above axes and titles, below the legend. */
const ORDER = { rects: 6, text: 7 } as const;

/** The draw and pointer handler loaded when the figure has a visible colorbar. */
export class ColorbarView implements ComponentView {
  readonly #rects: RectBatch;
  readonly #text: TextBatch;
  readonly #buildScenes: typeof buildColorbarScenes;
  readonly #updateEditControls: typeof updateEditControls;
  #editor: ReturnType<typeof updateEditControls>;
  #editable = false;
  #movable = false;

  constructor(
    ctx: ComponentDrawContext,
    buildScenes: typeof buildColorbarScenes,
    updateEditor: typeof updateEditControls,
  ) {
    this.#buildScenes = buildScenes;
    this.#updateEditControls = updateEditor;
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
      s.has('ticks') ||
      editEnabled(ctx, 'colorbarTitleText') !== this.#editable ||
      editEnabled(ctx, 'colorbarPosition') !== this.#movable;
    if (relevant) this.#draw(ctx);
  }

  #draw(ctx: ComponentDrawContext): void {
    this.#editable = editEnabled(ctx, 'colorbarTitleText');
    this.#movable = editEnabled(ctx, 'colorbarPosition');
    const bars: { entry: ColorbarEntry; scene: ColorbarScene }[] = [];
    const scenes = this.#buildScenes(
      ctx,
      oracleMeasure,
      this.#editable || this.#movable ? (entry, scene) => bars.push({ entry, scene }) : undefined,
    );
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
    this.#editor = this.#updateEditControls(
      this.#editor,
      ctx,
      bars.length
        ? ({ colorbarEditFields }) => colorbarEditFields(ctx, bars, this.#editable, this.#movable)
        : [],
    );
  }

  /** Links in colorbar titles and tick labels (E2.10). */
  handlePointer(event: ComponentPointerEvent): boolean {
    return (
      handleLinkPointer(event, this.#text.linkAt(event.x, event.y)) ||
      (this.#editor?.handlePointer(event) ?? false)
    );
  }

  dispose(): void {
    this.#editor?.dispose();
  }
}
