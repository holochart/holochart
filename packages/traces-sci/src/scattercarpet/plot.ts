/**
 * `scattercarpet` renderer (CHART-11): scatter's own view, on the points of the carpet. Where a trace
 * leaves its carpet, the parts of it are drawn by a view each, since they reach differently far:
 * markers and text only on the carpet, the line up to its edge, and fills beyond it (as in Plotly).
 */
import type { FullTrace } from '@mk7s/holochart-core';
import type {
  ComponentPointerEvent,
  TracePlotContext,
  TraceRenderer,
  TraceUpdatePlan,
  TraceView,
} from '@mk7s/holochart-runtime';
import type { Primitive } from '@mk7s/holochart-render';
import type { ScatterCalc } from '@mk7s/holochart-traces-basic';
import { linePath, linePathOptions } from '../polar/fill.ts';
import { planarScatterParts } from '../scatterpolar/defaults.ts';
import type { ScattercarpetCalc } from './calc.ts';
import { clipToCarpet } from './clip.ts';

type Context = TracePlotContext<ScattercarpetCalc>;

/** What one scatter view draws. */
interface Part {
  readonly trace: FullTrace;
  readonly calc: ScatterCalc;
}

const FULL: TraceUpdatePlan = { calc: true, plot: true, style: true, transform: true };

/** The line of a trace that leaves its carpet, cut at the edge. */
function cutLine({ trace, calc, transform }: Context): ScatterCalc | undefined {
  if (!/lines/.test(String(trace['mode'])) || !calc.carpet?.calc.grid) return undefined;
  const scales = { scaleX: Math.abs(transform.scaleX), scaleY: Math.abs(transform.scaleY) };
  const every = calc.every ?? calc;
  const arrows = planarScatterParts.arrows(trace);
  const backoff = arrows?.lineBackoff(trace, every);
  const path = backoff
    ? arrows!.backedOffPath(every.x, every.y, backoff, { ...linePathOptions(trace), ...scales })
    : linePath(trace, every, scales);
  const { width } = trace['line'] as { width?: number };
  const cut = clipToCarpet(path, calc.carpet.calc, scales, 0.5 + (width ?? 2) / 2);
  return cut && { ...every, ...cut, length: cut.x.length };
}

function partsOf({ trace, calc }: Context, cut: ScatterCalc | undefined): (Part | undefined)[] {
  if (!cut && !calc.every) return [{ trace, calc }];
  const flags = String(trace['mode']).split('+');
  const mode = flags.filter((f) => f !== 'lines').join('+') || 'none';
  const line = { ...(trace['line'] as object), shape: 'linear', backoff: 0 };
  return [
    { trace: { ...trace, mode, fill: 'none' }, calc },
    trace['fill'] === 'none'
      ? undefined
      : { trace: { ...trace, mode: 'none' }, calc: calc.every ?? calc },
    cut && {
      trace: { ...trace, mode: 'lines', fill: 'none', connectgaps: false, line },
      calc: cut,
    },
  ];
}

class ScattercarpetView implements TraceView<ScattercarpetCalc> {
  readonly #views: (
    { view: TraceView<ScatterCalc>; added: Set<Primitive<unknown>> } | undefined
  )[] = [];
  #cut: ScatterCalc | undefined;
  /** The scales the line was cut for, and how many parts there were. */
  #drawn = '';
  #parts = 0;

  constructor(ctx: Context) {
    this.update(ctx, FULL);
  }

  update(ctx: Context, plan: TraceUpdatePlan): void {
    const { scaleX, scaleY } = ctx.transform;
    const scales = `${scaleX} ${scaleY}`;
    const recut = plan.calc || plan.plot || scales !== this.#drawn;
    if (recut) this.#cut = cutLine(ctx);
    this.#drawn = scales;
    const parts = partsOf(ctx, this.#cut);
    // One view for the whole trace, or one for each part: the first draws something else then.
    const all = parts.length !== this.#parts;
    this.#parts = parts.length;
    for (let i = 0; i < 3; i++) {
      const [part, drawn] = [parts[i], this.#views[i]];
      if (part && drawn) {
        drawn.view.update(this.#context(ctx, part, drawn.added), all || (i && recut) ? FULL : plan);
      } else if (part) {
        const added = new Set<Primitive<unknown>>();
        const view = planarScatterParts.view(this.#context(ctx, part, added));
        this.#views[i] = { view, added };
      } else if (drawn) {
        drawn.view.dispose?.();
        for (const p of drawn.added) ctx.remove(p);
        this.#views[i] = undefined;
      }
    }
  }

  #context(
    ctx: Context,
    part: Part,
    added: Set<Primitive<unknown>>,
  ): TracePlotContext<ScatterCalc> {
    return {
      ...ctx,
      ...part,
      add: (p, viewport) => {
        added.add(p as Primitive<unknown>);
        return ctx.add(p, viewport);
      },
      remove: (p) => {
        added.delete(p as Primitive<unknown>);
        ctx.remove(p);
      },
    };
  }

  handlePointer(event: ComponentPointerEvent): boolean {
    return this.#views[0]?.view.handlePointer?.(event) === true;
  }

  dispose(): void {
    for (const drawn of this.#views) drawn?.view.dispose?.();
  }
}

export const scattercarpetRenderer: TraceRenderer<ScattercarpetCalc> = {
  create: (ctx) => new ScattercarpetView(ctx),
};
