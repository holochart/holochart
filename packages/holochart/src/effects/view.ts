/**
 * The view of `layout.effects` (V3-D3, `component.ts`), loaded with render's effects: one
 * `PresentationPass` per 3D scene and per cartesian subplot shown in the 2.5D view.
 *
 * - Scenes get both effects. The floor is the bottom of the axis box: the scene's aspect ratio
 *   in scene units, centered on the origin.
 * - The 2.5D view gets ambient occlusion only. Its prisms stand on the plot plane, so a shadow
 *   cast straight down would hide behind them.
 */
import { isPlainObject } from '@mk7s/holochart-core';
import type {
  PresentationModule,
  PresentationPass,
  PresentationSpec,
  Viewport,
} from '@mk7s/holochart-render';
import type { ComponentDrawContext, ComponentView } from '@mk7s/holochart-runtime';

type Container = Record<string, unknown>;

const num = (v: unknown, dflt: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : dflt;

export class EffectsView implements ComponentView {
  readonly #render: PresentationModule;
  readonly #passes = new Map<Viewport, PresentationPass>();

  constructor(ctx: ComponentDrawContext, render: PresentationModule) {
    this.#render = render;
    this.update(ctx);
  }

  update(ctx: ComponentDrawContext): void {
    const layout = ctx.fullLayout as Container;
    const e = (isPlainObject(layout['effects']) ? layout['effects'] : {}) as Container;
    const shadows = e['shadows'] === true;
    const ao = e['ambientocclusion'] === true;
    const ambientOcclusion = ao
      ? { intensity: num(e['aointensity'], 1), radius: num(e['aoradius'], 16) }
      : null;
    const wanted = new Map<Viewport, PresentationSpec>();
    for (const vp of ctx.chart?.three.viewports ?? []) {
      // A 3D scene: its viewport publishes its data transform (`subplot-scene`, …).
      if (vp.kind !== '3d' || !vp.dataTransform || !vp.name.startsWith('subplot-scene')) continue;
      const scene = layout[vp.name.slice('subplot-'.length)];
      const r = (isPlainObject(scene) ? scene['aspectratio'] : undefined) as Container | undefined;
      const [ax, ay, az] = [num(r?.['x'], 1), num(r?.['y'], 1), num(r?.['z'], 1)];
      wanted.set(vp, {
        shadows: shadows
          ? {
              center: [0, 0, -az / 2],
              width: ax * 1.3,
              height: ay * 1.3,
              reach: az,
              opacity: num(e['shadowopacity'], 0.4),
              blur: 0.08,
            }
          : null,
        ambientOcclusion,
      });
    }
    const view3d = layout['view3d'];
    if (ambientOcclusion && isPlainObject(view3d) && view3d['enabled'] === true) {
      for (const subplot of ctx.subplots.values()) {
        wanted.set(subplot.viewport, { shadows: null, ambientOcclusion });
      }
    }
    let changed = false;
    for (const [vp, pass] of this.#passes) {
      if (wanted.has(vp)) continue;
      pass.dispose();
      this.#passes.delete(vp);
      changed = true;
    }
    for (const [vp, spec] of wanted) {
      let pass = this.#passes.get(vp);
      if (!pass) {
        this.#passes.set(vp, (pass = new this.#render.PresentationPass()));
        changed = true;
      }
      pass.update(vp, spec);
    }
    if (changed) ctx.invalidate();
  }

  dispose(): void {
    for (const pass of this.#passes.values()) pass.dispose();
    this.#passes.clear();
  }
}
